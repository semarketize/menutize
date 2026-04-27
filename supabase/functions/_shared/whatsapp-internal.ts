/**
 * whatsapp-internal.ts
 * ----------------------------------------------------------------------------
 * Helper SERVER-SIDE (sem JWT de usuário) para enviar mensagens WhatsApp via
 * Z-API a partir de outras edge functions (webhooks, criação de pagamento).
 *
 * Por que existe: a função pública `whatsapp-send` exige usuário autenticado
 * (dono do restaurante ou super_admin) — adequada pro front, mas inviável pra
 * fluxos automáticos disparados por gateway/webhook.
 *
 * Esta versão usa a service role key e:
 *   - Carrega a integração Z-API ativa do restaurante.
 *   - Verifica o status da instância antes de enviar (evita logs de "queued"
 *     que nunca chegam).
 *   - Loga em `whatsapp_messages_log` e `customer_messages` igual ao endpoint
 *     público, mantendo histórico unificado.
 *   - Falha silenciosa: nunca propaga o erro pro chamador (fluxo de pagamento
 *     não pode quebrar por causa de WhatsApp).
 */

// deno-lint-ignore-file no-explicit-any
import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const DEFAULT_COUNTRY_CODE = "55";

function normalizePhone(input: string) {
  const digits = String(input || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith(DEFAULT_COUNTRY_CODE) ? digits : `${DEFAULT_COUNTRY_CODE}${digits}`;
}

function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, key);
}

export type InternalWhatsAppPayload = {
  restaurant_id: string;
  to_phone: string;
  customer_name?: string | null;
  message: string;
  /**
   * URL pública da imagem (JPG/PNG/WEBP). Quando presente, o envio usa
   * `/send-image` da Z-API com `image: <URL>` + `caption: <message>`,
   * conforme boas práticas (URL hospedada, não base64).
   */
  image_url?: string | null;
  message_type?: string;
  source_id?: string | null;
  order_id?: string | null;
  /**
   * Chave de idempotência opcional. Se já existir um log em
   * `whatsapp_messages_log` com `payload->>idempotency_key` igual a este valor
   * E status diferente de "failed", a função NÃO envia novamente — retorna
   * `{ ok: true, reason: "duplicate" }`. Use chaves estáveis por evento, ex:
   *   - PIX gerado:     `pix_generated:<order_id>`
   *   - Cartão recusado: `card_refused:<order_id>:<external_charge_id>`
   */
  idempotency_key?: string | null;
};

/**
 * Envia uma mensagem WhatsApp pelo Z-API do restaurante. Retorna informação
 * sobre o resultado mas NUNCA lança — chamador pode ignorar erro com segurança.
 */
export async function sendWhatsAppInternal(
  payload: InternalWhatsAppPayload,
): Promise<{ ok: boolean; reason?: string; provider_message_id?: string | null }> {
  const phone = normalizePhone(payload.to_phone);
  if (!phone) {
    return { ok: false, reason: "invalid_phone" };
  }
  const hasImage = !!payload.image_url;
  if (!hasImage && (!payload.message || !payload.message.trim())) {
    return { ok: false, reason: "empty_message" };
  }

  const admin = adminClient();

  // ---------- Idempotência ----------
  // Evita reenviar a mesma notificação quando o webhook/edge function é
  // reexecutado (retry do gateway, replay manual, etc.). Procuramos um log
  // anterior com a mesma chave e status de sucesso (sent/queued).
  if (payload.idempotency_key) {
    try {
      const { data: existing } = await admin
        .from("whatsapp_messages_log")
        .select("id, provider_message_id, status")
        .eq("restaurant_id", payload.restaurant_id)
        .eq("payload->>idempotency_key", payload.idempotency_key)
        .neq("status", "failed")
        .limit(1)
        .maybeSingle();
      if (existing) {
        return {
          ok: true,
          reason: "duplicate",
          provider_message_id: existing.provider_message_id ?? null,
        };
      }
    } catch (e) {
      // Não bloqueia envio em caso de erro na checagem — apenas loga.
      console.warn("[whatsapp-internal] falha na checagem de idempotência", e);
    }
  }

  let integration: any = null;
  try {
    const { data } = await admin
      .from("whatsapp_integrations")
      .select("*")
      .eq("restaurant_id", payload.restaurant_id)
      .maybeSingle();
    integration = data;
  } catch (e) {
    console.warn("[whatsapp-internal] erro ao carregar integração", e);
    return { ok: false, reason: "integration_load_failed" };
  }

  if (
    !integration ||
    integration.provider !== "zapi" ||
    !integration.provider_instance_id ||
    !integration.provider_token ||
    !integration.provider_client_token
  ) {
    return { ok: false, reason: "not_connected" };
  }

  // Pré-checagem rápida do status — evita marcar "sent" quando a instância
  // está desconectada (Z-API ainda devolve 200 nesse caso).
  let connected = false;
  try {
    const statusCheck = await fetch(
      `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}/status`,
      { headers: { "Client-Token": integration.provider_client_token } },
    );
    const statusJson: any = await statusCheck.json().catch(() => ({}));
    connected = !!statusJson?.connected;
  } catch {
    connected = false;
  }

  if (!connected) {
    return { ok: false, reason: "instance_disconnected" };
  }

  const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
  const headers = {
    "Content-Type": "application/json",
    "Client-Token": integration.provider_client_token,
  };

  let providerMessageId: string | null = null;
  let providerStatus = "queued";
  let rawResponse: unknown = null;
  let failure: { code?: string | null; message?: string | null } | null = null;

  try {
    const endpoint = hasImage ? "send-image" : "send-text";
    const body = hasImage
      ? { phone, image: payload.image_url, caption: (payload.message || "").trim() || undefined }
      : { phone, message: (payload.message || "").trim() };
    const response = await fetch(`${baseUrl}/${endpoint}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const json: any = await response.json().catch(() => ({}));
    rawResponse = json;

    if (!response.ok) {
      providerStatus = "failed";
      failure = {
        code: json?.error?.code?.toString?.() ?? null,
        message: json?.error ?? json?.message ?? JSON.stringify(json),
      };
    } else {
      providerMessageId = json?.messageId || json?.zaapId || json?.id || null;
      providerStatus = "sent";
    }
  } catch (e: any) {
    providerStatus = "failed";
    failure = { code: "fetch_error", message: e?.message || String(e) };
  }

  // Log unificado — mesmo schema que `whatsapp-send` usa.
  const sentAt = new Date().toISOString();
  const messageType = payload.message_type || "automation";
  const origin = payload.order_id ? "order_status" : "automation_internal";

  try {
    await admin.from("whatsapp_messages_log").insert({
      restaurant_id: payload.restaurant_id,
      to_phone: phone,
      payload: {
        ...payload,
        origin,
        idempotency_key: payload.idempotency_key ?? null,
      },
      status: providerStatus,
      provider_status: providerStatus,
      provider_message_id: providerMessageId,
      direction: "outbound",
      message_type: hasImage ? "image" : messageType,
      media_url: payload.image_url ?? null,
      caption: hasImage ? ((payload.message || "").trim() || null) : null,
      raw_response: rawResponse,
      sent_at: providerStatus === "sent" ? sentAt : null,
      failed_at: providerStatus === "failed" ? sentAt : null,
      error_code: failure?.code ?? null,
      error_message: failure?.message ?? null,
      order_id: payload.order_id ?? null,
    });

    await admin.from("customer_messages").insert({
      restaurant_id: payload.restaurant_id,
      customer_phone: phone,
      customer_name: payload.customer_name ?? null,
      direction: "outbound",
      message_text: hasImage
        ? ((payload.message || "").trim() || "Imagem enviada")
        : payload.message.trim(),
      message_type: messageType,
      source_id: payload.source_id ?? null,
      status: providerStatus,
      media_url: payload.image_url ?? null,
      media_type: hasImage ? "image" : null,
    });
  } catch (e) {
    console.warn("[whatsapp-internal] falha ao gravar log", e);
  }

  return {
    ok: providerStatus === "sent",
    reason: providerStatus === "sent" ? undefined : (failure?.message ?? "send_failed"),
    provider_message_id: providerMessageId,
  };
}

/* ===========================================================================
 * Templates curtos (fallback quando o restaurante não tem template
 * configurado em campaign_automations). Mantém tom amigável e auto-explicativo.
 * ========================================================================*/

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));

export function buildPixGeneratedMessage(args: {
  customerName?: string | null;
  orderNumber: number | string;
  totalAmount: number;
  qrCode: string;
  expiresAt?: string | null;
  restaurantName?: string | null;
  trackingLink?: string | null;
}): string {
  const greeting = args.customerName ? `Olá, ${args.customerName}!` : "Olá!";
  const restaurant = args.restaurantName ? ` no ${args.restaurantName}` : "";
  const lines: string[] = [
    `${greeting} 👋`,
    "",
    `Recebemos seu pedido *#${args.orderNumber}*${restaurant}.`,
    `Para confirmarmos, é só pagar o PIX de *${fmtBRL(args.totalAmount)}* abaixo:`,
    "",
    "*PIX Copia e Cola:*",
    args.qrCode,
  ];

  if (args.expiresAt) {
    try {
      const exp = new Date(args.expiresAt);
      const fmt = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      }).format(exp);
      lines.push("", `⏱ Esse PIX expira às ${fmt}.`);
    } catch { /* ignore */ }
  }

  if (args.trackingLink) {
    lines.push("", `Acompanhe seu pedido: ${args.trackingLink}`);
  }

  lines.push("", "Assim que o pagamento for confirmado, começaremos o preparo. 🍔");
  return lines.join("\n");
}

/* ===========================================================================
 * NOVO — PIX gerado em DUAS PARTES:
 *   1) Mensagem explicativa amigável (texto)
 *   2) Código PIX puro (copia-e-cola), sem nenhum texto adicional, para que
 *      o cliente consiga copiar com 1 toque no WhatsApp.
 *
 * Use `buildPixGeneratedIntro` + envie o `qr_code` cru como segunda mensagem.
 * Mantemos `buildPixGeneratedMessage` (acima) para compat / casos legados.
 * ========================================================================*/
export function buildPixGeneratedIntro(args: {
  customerName?: string | null;
  orderNumber: number | string;
  totalAmount: number;
  expiresAt?: string | null;
  restaurantName?: string | null;
  trackingLink?: string | null;
}): string {
  const greeting = args.customerName ? `Olá, ${args.customerName}!` : "Olá!";
  const restaurant = args.restaurantName ? ` no ${args.restaurantName}` : "";
  const lines: string[] = [
    `${greeting} 👋`,
    "",
    `Recebemos seu pedido *#${args.orderNumber}*${restaurant}.`,
    `Para confirmarmos, falta apenas o pagamento do PIX de *${fmtBRL(args.totalAmount)}*.`,
    "",
    "👇 Em seguida vou te enviar o *código PIX copia-e-cola*. Basta tocar nele para copiar e colar no app do seu banco.",
  ];

  if (args.expiresAt) {
    try {
      const exp = new Date(args.expiresAt);
      const fmt = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      }).format(exp);
      lines.push("", `⏱ Pague até *${fmt}* para garantir seu pedido.`);
    } catch { /* ignore */ }
  }

  if (args.trackingLink) {
    lines.push("", `Acompanhe seu pedido: ${args.trackingLink}`);
  }

  lines.push("", "Assim que o pagamento for confirmado, começaremos o preparo. 🍔");
  return lines.join("\n");
}

/* ===========================================================================
 * Lembrete de PIX pendente (gerado, não pago, ainda não expirado).
 * Disparado pelo cron `pix-pending-reminder-cron`. Também envia em 2 partes:
 * texto curto + código copia-e-cola.
 * ========================================================================*/
export function buildPixPendingReminderIntro(args: {
  customerName?: string | null;
  orderNumber: number | string;
  totalAmount: number;
  expiresAt?: string | null;
  restaurantName?: string | null;
}): string {
  const greeting = args.customerName ? `Oi, ${args.customerName}!` : "Oi!";
  const restaurant = args.restaurantName ? ` na ${args.restaurantName}` : "";
  const lines: string[] = [
    `${greeting} 👋`,
    "",
    `Vimos que o PIX do seu pedido *#${args.orderNumber}*${restaurant} ainda está aguardando pagamento.`,
    `Valor: *${fmtBRL(args.totalAmount)}*`,
    "",
    "Vou te enviar o *código PIX* novamente abaixo — é só tocar para copiar e colar no app do banco. 👇",
  ];

  if (args.expiresAt) {
    try {
      const exp = new Date(args.expiresAt);
      const fmt = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
      }).format(exp);
      lines.push("", `⏱ Pague até *${fmt}* para que seu pedido seja confirmado.`);
    } catch { /* ignore */ }
  }

  return lines.join("\n");
}

/* ===========================================================================
 * Recuperação de carrinho abandonado com link de pagamento.
 * Disparado pelo cron `cart-recovery-cron`.
 * ========================================================================*/
export function buildCartRecoveryMessage(args: {
  customerName?: string | null;
  subtotal: number;
  itemsPreview?: string | null;
  recoveryLink: string;
  restaurantName?: string | null;
}): string {
  const greeting = args.customerName ? `Oi, ${args.customerName}!` : "Oi!";
  const restaurant = args.restaurantName ? ` da ${args.restaurantName}` : "";
  const lines: string[] = [
    `${greeting} 👋`,
    "",
    `Vimos que você começou um pedido${restaurant} mas não chegou a finalizar.`,
  ];

  if (args.itemsPreview && args.itemsPreview.trim()) {
    lines.push("", `🛒 *Seu carrinho:*`, args.itemsPreview.trim());
  }

  lines.push(
    "",
    `💰 Total: *${fmtBRL(args.subtotal)}*`,
    "",
    "👉 *Continue de onde parou e finalize em segundos:*",
    args.recoveryLink,
    "",
    "Estamos prontos para preparar seu pedido! 🍔",
  );

  return lines.join("\n");
}

export function buildCardRefusedMessage(args: {
  customerName?: string | null;
  orderNumber: number | string;
  totalAmount: number;
  reason: "antifraud" | "bank" | "generic";
  providerDetailPt?: string | null;
  retryLink?: string | null;
  restaurantName?: string | null;
}): string {
  const greeting = args.customerName ? `Olá, ${args.customerName}.` : "Olá.";
  const restaurant = args.restaurantName ? ` no ${args.restaurantName}` : "";

  const headline =
    args.reason === "antifraud"
      ? "❌ Seu pagamento não foi aprovado pela análise antifraude da operadora."
      : args.reason === "bank"
        ? "❌ Seu pagamento foi recusado pelo banco emissor do cartão."
        : "❌ Não conseguimos aprovar seu pagamento no cartão.";

  const detail = args.providerDetailPt && args.providerDetailPt.trim()
    ? args.providerDetailPt.trim()
    : args.reason === "antifraud"
      ? "Isso costuma acontecer por critérios automáticos da operadora — *não houve cobrança no seu cartão*."
      : "Verifique limite, dados do cartão ou tente outro meio de pagamento.";

  const lines = [
    greeting,
    "",
    `${headline}`,
    `Pedido *#${args.orderNumber}* — total ${fmtBRL(args.totalAmount)}${restaurant}.`,
    "",
    detail,
    "",
    "👉 *Sugestões para concluir o pedido:*",
    "• Tentar outro cartão",
    "• Pagar via PIX (aprovação imediata)",
    "• Escolher pagamento na entrega/retirada",
  ];

  if (args.retryLink) {
    lines.push("", `Refaça o pagamento aqui: ${args.retryLink}`);
  }

  return lines.join("\n");
}

/* ===========================================================================
 * Confirmação de PIX pago — dispara assim que o gateway confirma o pagamento.
 * Mensagem curta com próximos passos (preparo + acompanhamento).
 * ========================================================================*/
export function buildPixPaidMessage(args: {
  customerName?: string | null;
  orderNumber: number | string;
  totalAmount: number;
  orderType?: "delivery" | "pickup" | "dine_in" | string | null;
  estimatedMinutes?: number | null;
  restaurantName?: string | null;
  trackingLink?: string | null;
}): string {
  const greeting = args.customerName ? `Olá, ${args.customerName}!` : "Olá!";
  const restaurant = args.restaurantName ? ` no ${args.restaurantName}` : "";

  const nextStep =
    args.orderType === "pickup"
      ? "Avisaremos por aqui assim que estiver pronto para retirada. 🛍️"
      : args.orderType === "dine_in"
        ? "Já estamos preparando seu pedido na mesa. 🍽️"
        : "Assim que sair para entrega, você recebe um novo aviso. 🛵";

  const lines = [
    `${greeting} ✅`,
    "",
    `Recebemos a confirmação do PIX de *${fmtBRL(args.totalAmount)}* para o pedido *#${args.orderNumber}*${restaurant}.`,
    "",
    "🍳 *Pedido em preparo!*",
    nextStep,
  ];

  if (args.estimatedMinutes && args.estimatedMinutes > 0) {
    lines.push("", `⏱ Tempo estimado: cerca de ${args.estimatedMinutes} min.`);
  }

  if (args.trackingLink) {
    lines.push("", `Acompanhe em tempo real: ${args.trackingLink}`);
  }

  lines.push("", "Obrigado pela preferência! 💙");
  return lines.join("\n");
}

/* ===========================================================================
 * PIX expirado / falhou — oferece opções claras de retomada.
 * Inclui link de retry direto na página do pedido (onde o cliente pode trocar
 * a forma de pagamento — outro PIX, cartão, ou pagar na entrega).
 * ========================================================================*/
export function buildPixFailedMessage(args: {
  customerName?: string | null;
  orderNumber: number | string;
  totalAmount: number;
  reason: "expired" | "failed";
  retryLink?: string | null;
  restaurantName?: string | null;
  acceptsCashOnDelivery?: boolean;
}): string {
  const greeting = args.customerName ? `Olá, ${args.customerName}.` : "Olá.";
  const restaurant = args.restaurantName ? ` no ${args.restaurantName}` : "";

  const headline =
    args.reason === "expired"
      ? "⏱ O PIX do seu pedido expirou."
      : "⚠️ Não conseguimos confirmar o pagamento do PIX.";

  const lines: string[] = [
    greeting,
    "",
    headline,
    `Pedido *#${args.orderNumber}* — total ${fmtBRL(args.totalAmount)}${restaurant}.`,
    "",
    "Mas calma, é rápido resolver! 👇",
    "",
    "👉 *Você pode escolher como pagar:*",
    "• Gerar um *novo PIX* (aprovação imediata)",
    "• Pagar com *cartão de crédito ou débito*",
  ];

  if (args.acceptsCashOnDelivery !== false) {
    lines.push("• Pagar *na entrega ou retirada* (dinheiro / maquininha)");
  }

  if (args.retryLink) {
    lines.push(
      "",
      `🔁 *Refaça o pagamento aqui:*`,
      args.retryLink,
    );
  } else {
    lines.push(
      "",
      "Acesse novamente o cardápio para refazer o pagamento ou nos chame por aqui que ajudamos! 💬",
    );
  }

  return lines.join("\n");
}