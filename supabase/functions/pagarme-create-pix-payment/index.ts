import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendWhatsAppInternal, buildPixGeneratedIntro } from "../_shared/whatsapp-internal.ts";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;
const PAGARME_MASTER_RECIPIENT_ID = Deno.env.get("PAGARME_MASTER_RECIPIENT_ID") || "";

function onlyDigits(value?: string | null) {
  return (value || "").replace(/\D/g, "");
}

function splitPhone(phone?: string | null) {
  const digits = onlyDigits(phone);
  if (digits.length < 10) return null;
  const local = digits.slice(-11);
  return {
    country_code: "55",
    area_code: local.slice(0, 2),
    number: local.slice(2),
  };
}

function isValidCPF(value?: string | null) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let d1 = 11 - (sum % 11);
  if (d1 >= 10) d1 = 0;
  if (d1 !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  let d2 = 11 - (sum % 11);
  if (d2 >= 10) d2 = 0;
  return d2 === Number(cpf[10]);
}

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

async function pagarmeFetch(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.pagar.me/core/v5${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      authorization: authHeader(),
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(json?.message || json?.errors?.[0]?.message || `Pagar.me ${response.status}`);
  }

  return json;
}

async function validateRecipientAccess(recipientId: string): Promise<void> {
  const res = await fetch(`https://api.pagar.me/core/v5/recipients/${recipientId}`, {
    headers: { accept: "application/json", authorization: authHeader() },
  });
  if (res.ok) return;
  const text = await res.text().catch(() => "");
  let detail = "";
  try {
    const json = text ? JSON.parse(text) : null;
    detail = json?.message || json?.errors?.[0]?.message || `HTTP ${res.status}`;
  } catch {
    detail = `HTTP ${res.status}`;
  }
  if (res.status === 401 || res.status === 403 || /authorization/i.test(detail)) {
    throw new Error(
      `A chave da Pagar.me configurada não tem acesso ao recipient ${recipientId}. ` +
        `Verifique se a PAGARME_SECRET_KEY pertence à mesma conta master e ao mesmo ambiente (test/live) do recipient. Detalhe: ${detail}`,
    );
  }
  if (res.status === 404) {
    throw new Error(
      `Recipient ${recipientId} não foi encontrado na conta atual da Pagar.me. Confirme o ID e a conta master associada à chave.`,
    );
  }
  throw new Error(`Falha ao validar recipient na Pagar.me: ${detail}`);
}

type SplitContext = {
  splits: Array<Record<string, unknown>>;
  snapshot: Record<string, unknown>;
  platformFeeAmount: number; // cents
  merchantAmount: number; // cents
  merchantRecipientId: string | null;
};

/**
 * Avalia se o restaurante pode receber pagamentos online via split.
 * O sinal canônico é o status do recipient na Pagar.me:
 *  - `active`               → pode receber e sacar
 *  - `registration` / `affiliation` → pode receber, ainda NÃO pode sacar (até 72h)
 *  - demais (refused/blocked/...) → bloqueado
 * Antes usávamos `onboarding_status === 'approved'`, o que rejeitava restaurantes
 * em affiliation indevidamente e fazia 100% do dinheiro cair na master.
 */
function evaluateRecipientEligibility(settings: any, recipient: any): {
  canTransact: boolean;
  blockReason?: string;
} {
  if (!recipient?.external_recipient_id) {
    return { canTransact: false, blockReason: "missing_recipient" };
  }
  if (!PAGARME_MASTER_RECIPIENT_ID) {
    return { canTransact: false, blockReason: "missing_master_recipient" };
  }
  if (settings?.payment_online_enabled === false) {
    return { canTransact: false, blockReason: "online_disabled" };
  }
  const meta = (recipient?.recipient_metadata as Record<string, unknown> | null) || {};
  const metaCanTransact = meta?.can_transact;
  const status = String(recipient?.recipient_status || "").toLowerCase();
  const statusAllowsTransact = ["active", "registration", "affiliation"].includes(status);
  const canTransact =
    typeof metaCanTransact === "boolean" ? metaCanTransact : statusAllowsTransact;
  if (!canTransact) {
    return { canTransact: false, blockReason: `recipient_status_${status || "unknown"}` };
  }
  return { canTransact: true };
}

function buildSplit(amountCents: number, settings: any, recipient: any): SplitContext {
  const merchantRecipientId = recipient?.external_recipient_id || null;
  const eligibility = evaluateRecipientEligibility(settings, recipient);
  if (!eligibility.canTransact) {
    return { splits: [], snapshot: { applied: false }, platformFeeAmount: 0, merchantAmount: amountCents, merchantRecipientId };
  }
  const pct = Number(settings?.platform_fee_percentage || 0);
  const fixed = Number(settings?.platform_fee_fixed_amount || 0);
  // Defesa em profundidade: a trigger no banco já bloqueia >50%, mas se chegar
  // aqui por bug ou cache, abortamos antes de gerar split inválido.
  if (pct < 0 || pct > 50) {
    throw new Error(`Configuração inválida: platform_fee_percentage = ${pct}% fora do intervalo permitido (0–50%).`);
  }
  const platformFeeAmount = Math.max(0, Math.round((amountCents * pct) / 100 + fixed * 100));
  const merchantAmount = Math.max(0, amountCents - platformFeeAmount);
  if (platformFeeAmount === 0 || merchantAmount === 0) {
    return { splits: [], snapshot: { applied: false, reason: "fee_zero" }, platformFeeAmount: 0, merchantAmount: amountCents, merchantRecipientId };
  }
  const splits = [
    {
      amount: merchantAmount,
      recipient_id: merchantRecipientId,
      type: "flat",
      options: { charge_processing_fee: true, charge_remainder_fee: true, liable: true },
    },
    {
      amount: platformFeeAmount,
      recipient_id: PAGARME_MASTER_RECIPIENT_ID,
      type: "flat",
      // liable: true segue a recomendação oficial Pagar.me — em chargeback,
      // a perda é proporcional ao split (Menutize devolve sua taxa de 1,5%).
      options: { charge_processing_fee: false, charge_remainder_fee: false, liable: true },
    },
  ];
  return {
    splits,
    snapshot: {
      applied: true,
      master_recipient_id: PAGARME_MASTER_RECIPIENT_ID,
      merchant_recipient_id: merchantRecipientId,
      platform_fee_percentage: pct,
      platform_fee_fixed_amount: fixed,
      platform_fee_amount_cents: platformFeeAmount,
      merchant_amount_cents: merchantAmount,
      total_amount_cents: amountCents,
    },
    platformFeeAmount,
    merchantAmount,
    merchantRecipientId,
  };
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { order_id, force } = await req.json();
    if (!order_id) throw new Error("order_id obrigatório");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: order, error } = await supabase
      .from("orders")
      .select("*")
      .eq("id", order_id)
      .maybeSingle();

    if (error || !order) throw new Error("Pedido não encontrado");

    // Busca o nome do restaurante para usar como descritor da cobrança
    // (evita que o cliente veja o nome da empresa master no app do banco).
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("name, slug, public_base_url")
      .eq("id", order.restaurant_id)
      .maybeSingle();
    const restaurantName = String(restaurant?.name || "Pedido").trim();
    // Pagar.me limita o descritor PIX a 13 chars úteis no extrato.
    const statementDescriptor = restaurantName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9 ]/g, "")
      .toUpperCase()
      .slice(0, 13)
      .trim() || "PEDIDO";

    const hasActiveQrCode = Boolean(
      order.payment_qr_code &&
      order.payment_qr_code_image &&
      order.payment_status === "awaiting_payment" &&
      order.payment_expires_at &&
      new Date(order.payment_expires_at).getTime() > Date.now(),
    );

    if (hasActiveQrCode && !force) {
      return new Response(JSON.stringify({
        success: true,
        order_id: order.id,
        qr_code: order.payment_qr_code,
        qr_code_image: order.payment_qr_code_image,
        expires_at: order.payment_expires_at,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const [{ data: settings }, { data: recipient }] = await Promise.all([
      supabase.from("restaurant_payment_settings").select("*").eq("restaurant_id", order.restaurant_id).maybeSingle(),
      supabase.from("restaurant_payment_recipients").select("*").eq("restaurant_id", order.restaurant_id).maybeSingle(),
    ]);

    // Bloqueia a cobrança online quando o recebedor do restaurante ainda não está apto.
    // Sem essa guarda, o pagamento sairia sem split e o valor inteiro cairia na conta master.
    // Usa o status real do recipient (segue regra Pagar.me: registration/affiliation
    // PODEM transacionar, só não podem sacar). Antes exigíamos onboarding_status='approved'
    // o que rejeitava restaurantes em affiliation indevidamente.
    const eligibility = evaluateRecipientEligibility(settings, recipient);
    if (!eligibility.canTransact) {
      const messageMap: Record<string, string> = {
        missing_recipient: "Pagamento online indisponível: a conta de recebimento ainda não foi cadastrada na Pagar.me.",
        missing_master_recipient: "Pagamento online indisponível: configuração da plataforma incompleta. Contate o suporte.",
        online_disabled: "Pagamento online está desativado para este restaurante.",
      };
      const reason = eligibility.blockReason || "unknown";
      const friendly =
        messageMap[reason] ||
        "Pagamento online indisponível: a conta de recebimento foi bloqueada/recusada pela Pagar.me. Use pagamento na entrega ou contate o suporte.";
      return new Response(
        JSON.stringify({
          success: false,
          error: friendly,
          block_reason: reason,
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const phone = splitPhone(order.customer_phone);
    const document = onlyDigits(order.customer_cpf);
    if (!isValidCPF(document)) {
      throw new Error("CPF inválido para gerar cobrança PIX");
    }
    const expiresIn = 60 * 30;
    const totalCents = Math.round(Number(order.total_amount) * 100);
    const splitCtx = buildSplit(totalCents, settings, recipient);

    // Valida que a chave configurada consegue ler o recipient antes de tentar criar a cobrança.
    // Isso evita erros confusos vindos do endpoint /orders quando há mismatch de ambiente/conta.
    if (splitCtx.splits.length > 0 && splitCtx.merchantRecipientId) {
      await validateRecipientAccess(splitCtx.merchantRecipientId);
      if (PAGARME_MASTER_RECIPIENT_ID) {
        await validateRecipientAccess(PAGARME_MASTER_RECIPIENT_ID);
      }
    }

    const items = Array.isArray(order.items) && order.items.length > 0
      ? order.items.map((item: any, index: number) => ({
          amount: Math.round(Number(item.price ?? 0) * 100),
          description: String(item.name || `Item ${index + 1}`).slice(0, 255),
          quantity: Number(item.quantity || 1),
          code: String(item.product_id || item.id || `item_${index + 1}`),
        }))
      : [{
          amount: totalCents,
          description: `Pedido #${order.order_number}`,
          quantity: 1,
          code: order.id,
        }];

    const payload = {
      code: order.id,
      items,
      customer: {
        name: order.customer_name || "Cliente",
        email: `${onlyDigits(order.customer_phone) || order.id}@cliente.marketize.app`,
        type: "individual",
        document: document || undefined,
        phones: phone ? { mobile_phone: phone } : undefined,
      },
      payments: [
        {
          payment_method: "pix",
          pix: {
            expires_in: expiresIn,
            additional_information: [
              { name: "Pedido", value: `#${order.order_number}` },
              { name: "Estabelecimento", value: restaurantName.slice(0, 50) },
            ],
          },
          statement_descriptor: statementDescriptor,
          ...(splitCtx.splits.length > 0 ? { split: splitCtx.splits } : {}),
        },
      ],
      metadata: {
        order_id: order.id,
        restaurant_id: order.restaurant_id,
        restaurant_name: restaurantName,
      },
    };

    const pagarmeOrder = await pagarmeFetch("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    const charge = pagarmeOrder?.charges?.[0] || null;
    const transaction = charge?.last_transaction || null;
    const qrCode = transaction?.qr_code || null;
    const qrCodeUrl = transaction?.qr_code_url || null;
    const expiresAt = transaction?.expires_at || null;

    if (!qrCode || !qrCodeUrl) {
      throw new Error("A Pagar.me não retornou o QR Code do PIX");
    }

    const paymentDetails = {
      ...((order.payment_details as Record<string, unknown> | null) ?? {}),
      provider_label: "Pagar.me",
      checkout_mode: "white_label",
      checkout_type: "pix",
      provider_status: charge?.status || pagarmeOrder?.status || "pending",
      qr_code_url: qrCodeUrl,
      transaction_id: transaction?.id || null,
      pagarme_order_id: pagarmeOrder?.id || null,
      split: splitCtx.snapshot,
    };

    const { error: updateError } = await supabase
      .from("orders")
      .update({
        status: order.status === "cancelled" ? "pending" : order.status,
        payment_status: "awaiting_payment",
        payment_gateway_provider: "pagarme",
        payment_qr_code: qrCode,
        payment_qr_code_image: qrCodeUrl,
        payment_expires_at: expiresAt,
        payment_external_checkout_id: pagarmeOrder?.id || order.payment_external_checkout_id,
        payment_external_charge_id: charge?.id || order.payment_external_charge_id,
        payment_external_pix_id: transaction?.id || order.payment_external_pix_id,
        payment_details: paymentDetails,
        payment_split_snapshot: splitCtx.snapshot,
      })
      .eq("id", order.id);

    if (updateError) throw new Error(updateError.message);

    // Upsert payment_transactions (one per order/provider)
    const totalGross = Number(order.total_amount || 0);
    const platformFeeReais = splitCtx.platformFeeAmount / 100;
    const merchantNetReais = splitCtx.merchantAmount / 100;
    const { data: existingTx } = await supabase
      .from("payment_transactions")
      .select("id")
      .eq("order_id", order.id)
      .eq("provider", "pagarme")
      .maybeSingle();

    const txPayload = {
      restaurant_id: order.restaurant_id,
      order_id: order.id,
      provider: "pagarme" as const,
      payment_method: "pix" as const,
      transaction_status: "pending" as const,
      amount_gross: totalGross,
      amount_net: splitCtx.splits.length > 0 ? merchantNetReais : totalGross,
      platform_fee_amount: splitCtx.splits.length > 0 ? platformFeeReais : 0,
      gateway_fee_amount: 0,
      external_checkout_id: pagarmeOrder?.id || null,
      external_charge_id: charge?.id || null,
      external_pix_id: transaction?.id || null,
      split_snapshot: splitCtx.snapshot,
      transaction_metadata: {
        provider_status: charge?.status || pagarmeOrder?.status || "pending",
        qr_code_url: qrCodeUrl,
        expires_at: expiresAt,
      },
    };

    if (existingTx) {
      await supabase.from("payment_transactions").update(txPayload).eq("id", existingTx.id);
    } else {
      await supabase.from("payment_transactions").insert(txPayload);
    }

    // ──────────────────────────────────────────────────────────────────────
    // WhatsApp: notifica o cliente que o PIX foi gerado e está aguardando.
    // Falha silenciosa — fluxo de pagamento não pode quebrar por causa disso.
    // ──────────────────────────────────────────────────────────────────────
    if (order.customer_phone) {
      try {
        // Origin do tracking link: como esta função roda no servidor, usamos o
        // domínio publicado padrão. Se o restaurante tiver outro app URL custom,
        // troque aqui. Por ora deixamos relativo (cliente abre via WhatsApp).
        const baseUrl = (restaurant?.public_base_url || "https://tasty-tables-now.lovable.app")
          .toString()
          .trim()
          .replace(/\/+$/, "") || "https://tasty-tables-now.lovable.app";
        const trackingLink = restaurant?.slug
          ? `${baseUrl}/menu/${restaurant.slug}/pedido/${order.id}`
          : null;

        // ── Mensagem 1/2: texto explicativo ────────────────────────────────
        const intro = buildPixGeneratedIntro({
          customerName: order.customer_name,
          orderNumber: order.order_number,
          totalAmount: Number(order.total_amount || 0),
          expiresAt,
          restaurantName: restaurant?.name || null,
          trackingLink,
        });

        const r1 = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone,
          customer_name: order.customer_name,
          message: intro,
          message_type: "pix_generated_intro",
          order_id: order.id,
          idempotency_key: `pix_generated_intro:${order.id}`,
        });

        // Pequeno delay para garantir ordem de chegada das mensagens no WhatsApp.
        await new Promise((res) => setTimeout(res, 700));

        // ── Mensagem 2/2: código PIX puro (copia-e-cola) ───────────────────
        // IMPORTANTE: enviar o código sem nada em volta, para o cliente
        // conseguir copiar com 1 toque na bolha do WhatsApp.
        const r2 = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone,
          customer_name: order.customer_name,
          message: qrCode,
          message_type: "pix_generated_code",
          order_id: order.id,
          idempotency_key: `pix_generated_code:${order.id}`,
        });
        console.info("[pagarme-create-pix-payment] WhatsApp PIX gerado (2 partes)", {
          order_id: order.id,
          intro_ok: r1.ok,
          code_ok: r2.ok,
        });
      } catch (e) {
        console.warn("[pagarme-create-pix-payment] falha ao notificar WhatsApp", e);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      order_id: order.id,
      qr_code: qrCode,
      qr_code_image: qrCodeUrl,
      expires_at: expiresAt,
      split_applied: splitCtx.splits.length > 0,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error: any) {
    console.error("[pagarme-create-pix-payment]", error);
    return new Response(JSON.stringify({ success: false, error: error.message || "Erro ao gerar PIX" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});