import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import {
import { getWebhookCorsHeaders, webhookCorsPreflight } from "../_shared/cors.ts";
  sendWhatsAppInternal,
  buildPixPaidMessage,
  buildPixFailedMessage,
} from "../_shared/whatsapp-internal.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_WEBHOOK_SECRET = Deno.env.get("PAGARME_WEBHOOK_SECRET") || "";
/**
 * Quando `true`, processa eventos mesmo sem assinatura (signature_valid=false).
 * Útil em sandbox / até reconfigurar o secret no painel da Pagar.me.
 * Em produção, deixar default `false` por segurança.
 */
// Hardcoded false: previously this allowed an environment-toggle bypass of
// HMAC validation, which an attacker could exploit to forge `paid` events.
// HMAC is now always required.
const ALLOW_UNSIGNED = false;

type InternalPaymentStatus = "awaiting_payment" | "paid" | "failed" | "expired" | "refunded";
type TransactionStatus =
  | "pending"
  | "authorized"
  | "paid"
  | "captured"
  | "refunded"
  | "cancelled"
  | "failed"
  | "chargeback";

function safeJsonParse(text: string) {
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function normalizeSignature(value: string | null) {
  if (!value) return "";
  return value.replace(/^sha256=/i, "").trim();
}

async function signPayload(payload: string, secret: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  const bytes = new Uint8Array(signature);
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
  const base64 = btoa(String.fromCharCode(...bytes));
  return { hex, base64 };
}

async function verifySignature(req: Request, rawBody: string) {
  if (!PAGARME_WEBHOOK_SECRET) {
    // Fail closed: if no secret is configured we cannot trust the webhook.
    return { valid: false, reason: "secret not configured" };
  }

  const received = normalizeSignature(
    req.headers.get("x-hub-signature-256") ||
      req.headers.get("x-hub-signature") ||
      req.headers.get("x-signature"),
  );

  if (!received) {
    return { valid: false, reason: "missing signature header" };
  }

  const { hex, base64 } = await signPayload(rawBody, PAGARME_WEBHOOK_SECRET);
  const valid = received === hex || received === base64;

  return {
    valid,
    reason: valid ? undefined : "signature mismatch",
    received,
  };
}

function collectStrings(value: unknown, results = new Set<string>()): Set<string> {
  if (typeof value === "string" && value.trim()) {
    results.add(value.trim());
    return results;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, results);
    return results;
  }
  if (value && typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      collectStrings(entry, results);
    }
  }
  return results;
}

function extractEvent(payload: Record<string, unknown>) {
  return String(payload.event || payload.type || payload.action || "unknown");
}

function extractStatus(payload: Record<string, unknown>) {
  const candidates = [
    payload.current_status,
    payload.status,
    payload?.data && (payload.data as Record<string, unknown>).current_status,
    payload?.data && (payload.data as Record<string, unknown>).status,
    payload?.order && (payload.order as Record<string, unknown>).status,
    payload?.charge && (payload.charge as Record<string, unknown>).status,
    payload?.invoice && (payload.invoice as Record<string, unknown>).status,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim().toLowerCase();
  }

  return null;
}

function mapStatus(event: string, providerStatus: string | null): {
  payment_status?: InternalPaymentStatus;
  order_status?: string;
  timestampField?: string;
  transaction_status?: TransactionStatus;
  transaction_timestampField?: string;
} {
  const status = providerStatus?.toLowerCase() || "";
  const normalizedEvent = event.toLowerCase();

  if (
    normalizedEvent.includes("paid") ||
    ["paid", "captured", "succeeded", "success", "authorized", "authorizing"].includes(status)
  ) {
    const isAuthorized = ["authorized", "authorizing"].includes(status);
    return {
      payment_status: "paid",
      order_status: "confirmed",
      timestampField: "paid_at",
      transaction_status: isAuthorized ? "authorized" : "paid",
      transaction_timestampField: isAuthorized ? "authorized_at" : "paid_at",
    };
  }

  if (
    normalizedEvent.includes("chargeback") ||
    ["chargedback", "chargeback"].includes(status)
  ) {
    return {
      payment_status: "refunded",
      timestampField: "payment_chargeback_at",
      transaction_status: "chargeback",
      transaction_timestampField: "chargeback_at",
    };
  }

  if (
    normalizedEvent.includes("refunded") ||
    normalizedEvent.includes("refund") ||
    ["refunded", "refund", "partial_refunded", "partially_refunded"].includes(status)
  ) {
    return {
      payment_status: "refunded",
      timestampField: "payment_refunded_at",
      transaction_status: "refunded",
      transaction_timestampField: "refunded_at",
    };
  }

  if (
    normalizedEvent.includes("canceled") ||
    normalizedEvent.includes("cancelled") ||
    ["canceled", "cancelled", "voided"].includes(status)
  ) {
    return {
      payment_status: "failed",
      order_status: "cancelled",
      timestampField: "payment_cancelled_at",
      transaction_status: "cancelled",
      transaction_timestampField: "cancelled_at",
    };
  }

  if (
    normalizedEvent.includes("expired") ||
    ["expired", "overdue"].includes(status)
  ) {
    return {
      payment_status: "expired",
      order_status: "cancelled",
      timestampField: "payment_failed_at",
      transaction_status: "failed",
      transaction_timestampField: "failed_at",
    };
  }

  if (
    normalizedEvent.includes("failed") ||
    normalizedEvent.includes("rejected") ||
    ["failed", "declined", "refused", "rejected", "denied"].includes(status)
  ) {
    return {
      payment_status: "failed",
      order_status: "cancelled",
      timestampField: "payment_failed_at",
      transaction_status: "failed",
      transaction_timestampField: "failed_at",
    };
  }

  if (
    normalizedEvent.includes("pending") ||
    normalizedEvent.includes("created") ||
    normalizedEvent.includes("processing") ||
    ["pending", "processing", "waiting_payment", "generated"].includes(status)
  ) {
    return { payment_status: "awaiting_payment", transaction_status: "pending" };
  }

  return {};
}

function extractIds(payload: Record<string, unknown>) {
  const data = (payload.data as Record<string, unknown> | undefined) || {};
  const order = (payload.order as Record<string, unknown> | undefined) || {};
  const charge = (payload.charge as Record<string, unknown> | undefined) || {};
  const invoice = (payload.invoice as Record<string, unknown> | undefined) || {};
  const metadata = {
    ...(payload.metadata && typeof payload.metadata === "object" ? payload.metadata as Record<string, unknown> : {}),
    ...(data.metadata && typeof data.metadata === "object" ? data.metadata as Record<string, unknown> : {}),
    ...(order.metadata && typeof order.metadata === "object" ? order.metadata as Record<string, unknown> : {}),
    ...(charge.metadata && typeof charge.metadata === "object" ? charge.metadata as Record<string, unknown> : {}),
  };

  const orderId = typeof metadata.order_id === "string"
    ? metadata.order_id
    : typeof payload.order_id === "string"
      ? payload.order_id
      : typeof order.id === "string"
        ? order.id
        : null;

  const externalPaymentId = typeof charge.id === "string"
    ? charge.id
    : typeof invoice.id === "string"
      ? invoice.id
      : typeof data.id === "string"
        ? data.id
        : typeof payload.id === "string"
          ? payload.id
          : null;

  const checkoutId = typeof payload.checkout_id === "string"
    ? payload.checkout_id
    : typeof data.checkout_id === "string"
      ? data.checkout_id
      : typeof metadata.checkout_id === "string"
        ? metadata.checkout_id
        : null;

  const pixId = typeof payload.pix_id === "string"
    ? payload.pix_id
    : typeof data.pix_id === "string"
      ? data.pix_id
      : typeof metadata.pix_id === "string"
        ? metadata.pix_id
        : externalPaymentId;

  return {
    orderId,
    externalPaymentId,
    checkoutId,
    pixId,
    eventId: typeof payload.id === "string" ? payload.id : externalPaymentId,
    metadata,
  };
}

// deno-lint-ignore no-explicit-any
async function findOrder(supabase: any, payload: Record<string, unknown>) {
  const { orderId, externalPaymentId, checkoutId, pixId } = extractIds(payload);

  if (orderId) {
    const byId = await supabase.from("orders").select("*").eq("id", orderId).maybeSingle();
    if (byId.data) return byId.data;
  }

  const candidateIds = Array.from(collectStrings({ externalPaymentId, checkoutId, pixId }));
  for (const candidate of candidateIds) {
    const queries = [
      supabase.from("orders").select("*").eq("payment_external_charge_id", candidate).maybeSingle(),
      supabase.from("orders").select("*").eq("payment_external_checkout_id", candidate).maybeSingle(),
      supabase.from("orders").select("*").eq("payment_external_pix_id", candidate).maybeSingle(),
    ];

    for (const query of queries) {
      const result = await query;
      if (result.data) return result.data;
    }
  }

  return null;
}

async function logWebhookAttempt(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  params: {
    event: string;
    payload: Record<string, unknown>;
    signatureValid: boolean | null;
    errorMessage?: string | null;
    externalEventId?: string | null;
    externalPaymentId?: string | null;
    eventMetadata?: Record<string, unknown>;
  },
) {
  const { data } = await supabase
    .from("payment_webhooks_log")
    .insert({
      event: params.event,
      payload: params.payload,
      event_metadata: params.eventMetadata ?? {},
      external_event_id: params.externalEventId ?? null,
      external_payment_id: params.externalPaymentId ?? null,
      provider: "pagarme",
      processed: false,
      signature_valid: params.signatureValid,
      error_message: params.errorMessage ?? null,
    })
    .select("id")
    .maybeSingle();

  return data?.id ?? null;
}

/**
 * Mapeia status bruto do recipient da Pagar.me para o enum local.
 */
function mapRecipientStatus(raw: string | null | undefined) {
  const s = String(raw || "").toLowerCase().trim();
  if (
    [
      "active",
      "registration",
      "affiliation",
      "refused",
      "suspended",
      "blocked",
      "inactive",
    ].includes(s)
  ) {
    return s as
      | "active"
      | "registration"
      | "affiliation"
      | "refused"
      | "suspended"
      | "blocked"
      | "inactive";
  }
  return "under_review" as const;
}

/**
 * Processa eventos relacionados à conta do recebedor (recipient.*) e
 * a movimentações financeiras (transfer.* / withdraw.*).
 */
async function handleAccountEvent(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  event: string,
  payload: Record<string, unknown>,
) {
  const data = (payload.data as Record<string, unknown>) || payload;

  // -------- recipient.* --------
  if (event.startsWith("recipient.")) {
    const recipientObj =
      (data.recipient as Record<string, unknown>) ||
      (payload.recipient as Record<string, unknown>) ||
      data;
    const externalRecipientId =
      (recipientObj?.id as string) || (data?.id as string) || null;
    if (!externalRecipientId) return;

    const rawStatus = String(recipientObj?.status || data?.status || "").toLowerCase();
    const normalized = mapRecipientStatus(rawStatus);

    const { data: existing } = await supabase
      .from("restaurant_payment_recipients")
      .select("restaurant_id, recipient_status, recipient_metadata")
      .eq("external_recipient_id", externalRecipientId)
      .maybeSingle();

    if (!existing) {
      console.warn("[pagarme-webhook] recipient not found locally", externalRecipientId);
      return;
    }

    const previousStatus = (existing.recipient_status as string) || null;
    const previousMeta =
      (existing.recipient_metadata as Record<string, unknown> | null) || {};
    const history = Array.isArray(previousMeta.status_history)
      ? (previousMeta.status_history as Array<Record<string, unknown>>)
      : [];
    const statusChanged = previousStatus !== normalized;
    const newHistory = statusChanged
      ? [
          ...history.slice(-19),
          {
            from: previousStatus,
            to: normalized,
            pagarme_status: rawStatus,
            via: "webhook",
            event,
            at: new Date().toISOString(),
          },
        ]
      : history;

    await supabase
      .from("restaurant_payment_recipients")
      .update({
        recipient_status: normalized,
        last_synced_at: new Date().toISOString(),
        recipient_metadata: {
          ...previousMeta,
          pagarme_status: rawStatus,
          can_transact: ["active", "registration", "affiliation"].includes(normalized),
          can_withdraw: normalized === "active",
          status_history: newHistory,
          last_webhook_event: event,
          last_webhook_at: new Date().toISOString(),
        },
      })
      .eq("external_recipient_id", externalRecipientId);

    // Transição para active → atualiza settings + cria notificação.
    if (normalized === "active" && previousStatus !== "active") {
      const { data: settings } = await supabase
        .from("restaurant_payment_settings")
        .select("approved_at, payment_online_enabled")
        .eq("restaurant_id", existing.restaurant_id)
        .maybeSingle();

      await supabase
        .from("restaurant_payment_settings")
        .update({
          onboarding_status: "approved",
          approved_at: settings?.approved_at ?? new Date().toISOString(),
          status_reason: null,
          payment_online_enabled: settings?.payment_online_enabled ?? true,
        })
        .eq("restaurant_id", existing.restaurant_id);

      await supabase.from("admin_notifications").insert({
        restaurant_id: existing.restaurant_id,
        type: "pagarme_recipient_approved",
        title: "🎉 Sua conta de pagamentos foi aprovada!",
        message:
          "A Pagar.me aprovou sua conta. Você já pode solicitar saques do saldo disponível.",
        data: { recipient_id: externalRecipientId, via: "webhook" },
      });
    }

    // Transição active → affiliation/registration: marca como "in_review" mas
    // mantém payment_online_enabled (a Pagar.me ainda permite TRANSACIONAR,
    // só bloqueia saque). Antes essa transição não era tratada e o
    // onboarding_status ficava preso em "approved", mascarando o real estado.
    if (
      ["affiliation", "registration"].includes(normalized) &&
      previousStatus === "active"
    ) {
      await supabase
        .from("restaurant_payment_settings")
        .update({
          onboarding_status: "in_review",
          status_reason:
            `Pagar.me reverteu a conta para "${rawStatus}". Você ainda pode receber pagamentos, mas saques estão temporariamente bloqueados (até 72h).`,
        })
        .eq("restaurant_id", existing.restaurant_id);

      await supabase.from("admin_notifications").insert({
        restaurant_id: existing.restaurant_id,
        type: "pagarme_recipient_pending_review",
        title: "⏳ Sua conta voltou para análise",
        message:
          "Você continua podendo receber pagamentos online, mas a Pagar.me suspendeu temporariamente os saques. Em geral resolve sozinho em até 72h.",
        data: { recipient_id: externalRecipientId, status: rawStatus, previous_status: previousStatus },
      });
    }

    if (["refused", "suspended", "blocked", "inactive"].includes(normalized)) {
      await supabase
        .from("restaurant_payment_settings")
        .update({
          onboarding_status: "rejected",
          rejected_at: new Date().toISOString(),
          payment_online_enabled: false,
          status_reason: `Pagar.me marcou a conta como ${rawStatus}.`,
        })
        .eq("restaurant_id", existing.restaurant_id);

      await supabase.from("admin_notifications").insert({
        restaurant_id: existing.restaurant_id,
        type: "pagarme_recipient_blocked",
        title: "⚠️ Sua conta de pagamentos foi bloqueada",
        message: `A Pagar.me marcou sua conta como "${rawStatus}". Pagamentos online foram desativados. Entre em contato com o suporte.`,
        data: { recipient_id: externalRecipientId, status: rawStatus },
      });
    }
    return;
  }

  // -------- transfer.* / withdraw.* --------
  if (event.startsWith("transfer.") || event.startsWith("withdraw.")) {
    const obj =
      (data.transfer as Record<string, unknown>) ||
      (data.withdraw as Record<string, unknown>) ||
      data;
    const externalId = (obj?.id as string) || null;
    if (!externalId) return;

    const rawStatus = String(obj?.status || "").toLowerCase().trim();
    const mapped = mapWithdrawalStatus(event, rawStatus);
    const failureReason =
      (obj?.failure_reason as string) ||
      ((obj?.failure as Record<string, unknown> | null)?.reason as string) ||
      ((obj?.error as Record<string, unknown> | null)?.message as string) ||
      null;
    const eventTimestamp =
      (typeof payload.created_at === "string" && payload.created_at) ||
      (typeof obj?.updated_at === "string" && obj.updated_at) ||
      new Date().toISOString();

    // Tenta encontrar saque por external_withdrawal_id.
    const { data: existing } = await supabase
      .from("pagarme_withdrawals")
      .select("id, restaurant_id, status, processed_at, metadata, failure_reason")
      .eq("external_withdrawal_id", externalId)
      .maybeSingle();

    if (existing) {
      const previousMeta =
        (existing.metadata as Record<string, unknown> | null) || {};
      const processedEvents = Array.isArray(previousMeta.processed_events)
        ? (previousMeta.processed_events as string[])
        : [];
      const eventKey = `${event}:${externalId}:${rawStatus}:${eventTimestamp}`;

      // Idempotência: se este evento já foi processado, ignora silenciosamente.
      if (processedEvents.includes(eventKey)) {
        console.log("[pagarme-webhook] withdraw event already processed", {
          externalId,
          eventKey,
        });
        return;
      }

      // Não regredir status: se já está num estado terminal, ignora pendentes.
      const currentIsTerminal = isTerminalWithdrawalStatus(existing.status);
      const incomingIsTerminal = isTerminalWithdrawalStatus(mapped.status);
      if (currentIsTerminal && !incomingIsTerminal) {
        console.warn("[pagarme-webhook] ignoring non-terminal after terminal", {
          externalId,
          current: existing.status,
          incoming: mapped.status,
        });
        return;
      }

      const update: Record<string, unknown> = {
        status: mapped.status || existing.status,
        metadata: {
          ...previousMeta,
          processed_events: [...processedEvents.slice(-19), eventKey],
          last_webhook_event: event,
          last_webhook_at: new Date().toISOString(),
          last_provider_status: rawStatus,
          pagarme_payload: obj,
        },
        updated_at: new Date().toISOString(),
      };

      // failure_reason: sempre setar quando vier; limpar quando completar com sucesso.
      if (failureReason) {
        update.failure_reason = failureReason;
      } else if (mapped.status === "paid" || mapped.status === "completed") {
        update.failure_reason = null;
      }

      // processed_at: define no primeiro evento terminal.
      if (incomingIsTerminal && !existing.processed_at) {
        update.processed_at = eventTimestamp;
      }

      const { error: updateErr } = await supabase
        .from("pagarme_withdrawals")
        .update(update)
        .eq("id", existing.id);

      if (updateErr) {
        console.error("[pagarme-webhook] withdrawal update error", updateErr);
        throw updateErr;
      }

      // Atualiza o último run de saque automático vinculado, se houver.
      await supabase
        .from("pagarme_auto_withdraw_runs")
        .update({
          status: mapped.status === "failed" || mapped.status === "cancelled"
            ? "failed"
            : mapped.status === "paid" || mapped.status === "completed"
              ? "success"
              : "pending",
          error_message: failureReason ?? null,
        })
        .eq("withdrawal_id", existing.id);

      // Notifica o admin em casos terminais relevantes.
      if (incomingIsTerminal) {
        const isFailure = mapped.status === "failed" || mapped.status === "cancelled";
        await supabase.from("admin_notifications").insert({
          restaurant_id: existing.restaurant_id,
          type: isFailure ? "pagarme_withdrawal_failed" : "pagarme_withdrawal_completed",
          title: isFailure
            ? "❌ Saque recusado pela Pagar.me"
            : "✅ Saque concluído com sucesso",
          message: isFailure
            ? `Seu saque foi recusado${failureReason ? `: ${failureReason}` : "."} Verifique o financeiro.`
            : "Seu saque foi processado e o valor foi enviado para sua conta bancária.",
          data: {
            withdrawal_id: existing.id,
            external_withdrawal_id: externalId,
            provider_status: rawStatus,
            failure_reason: failureReason,
          },
        });
      }
    } else {
      // Webhook chegou sem registro prévio — registra para auditoria.
      const recipientId =
        (obj?.recipient_id as string) ||
        ((obj?.recipient as Record<string, unknown> | null)?.id as string) ||
        null;
      let restaurantId: string | null = null;
      if (recipientId) {
        const { data: rec } = await supabase
          .from("restaurant_payment_recipients")
          .select("restaurant_id")
          .eq("external_recipient_id", recipientId)
          .maybeSingle();
        restaurantId = (rec?.restaurant_id as string) || null;
      }
      if (restaurantId) {
        const amountCents = Number(obj?.amount) || 0;
        const feeCents = Number(obj?.fee) || 0;
        const incomingIsTerminal = isTerminalWithdrawalStatus(mapped.status);
        await supabase.from("pagarme_withdrawals").insert({
          restaurant_id: restaurantId,
          external_withdrawal_id: externalId,
          amount: amountCents / 100,
          fee: feeCents / 100,
          status: mapped.status || rawStatus || "unknown",
          failure_reason: failureReason,
          processed_at: incomingIsTerminal ? eventTimestamp : null,
          metadata: {
            source: "webhook_only",
            last_webhook_event: event,
            last_webhook_at: new Date().toISOString(),
            last_provider_status: rawStatus,
            processed_events: [`${event}:${externalId}:${rawStatus}:${eventTimestamp}`],
            pagarme_payload: obj,
          },
        });
      }
    }
    return;
  }
}

/**
 * Mapeia status bruto de transfer/withdraw da Pagar.me para o conjunto interno:
 *   pending | processing | paid | failed | cancelled
 * Eventos transfer.failed / transfer.canceled têm prioridade sobre o status.
 */
function mapWithdrawalStatus(event: string, rawStatus: string): { status: string } {
  const e = event.toLowerCase();
  const s = rawStatus.toLowerCase();

  if (e.endsWith(".failed") || e.endsWith(".rejected") ||
    ["failed", "rejected", "denied", "refused"].includes(s)) {
    return { status: "failed" };
  }
  if (e.endsWith(".canceled") || e.endsWith(".cancelled") ||
    ["canceled", "cancelled", "voided"].includes(s)) {
    return { status: "cancelled" };
  }
  if (e.endsWith(".paid") || e.endsWith(".completed") || e.endsWith(".succeeded") ||
    ["paid", "completed", "transferred", "succeeded", "success"].includes(s)) {
    return { status: "paid" };
  }
  if (e.endsWith(".processing") || ["processing", "in_transit"].includes(s)) {
    return { status: "processing" };
  }
  if (e.endsWith(".created") || e.endsWith(".pending") ||
    ["pending", "created", "waiting", "scheduled"].includes(s)) {
    return { status: "pending" };
  }
  return { status: s || "pending" };
}

function isTerminalWithdrawalStatus(status: string | null | undefined): boolean {
  return ["paid", "completed", "failed", "cancelled"].includes(String(status || "").toLowerCase());
}

async function processWebhook(rawBody: string, req: Request) {
  const payload = safeJsonParse(rawBody) as Record<string, unknown>;
  const event = extractEvent(payload);
  const status = extractStatus(payload);
  const ids = extractIds(payload);
  const signature = await verifySignature(req, rawBody);

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Coleta headers úteis para diagnóstico quando assinatura falha.
  const debugHeaders = signature.valid
    ? null
    : {
        had_x_hub_signature_256: !!req.headers.get("x-hub-signature-256"),
        had_x_hub_signature: !!req.headers.get("x-hub-signature"),
        had_x_signature: !!req.headers.get("x-signature"),
        user_agent: req.headers.get("user-agent"),
        content_type: req.headers.get("content-type"),
      };

  if (!signature.valid) {
    console.warn("[pagarme-webhook] signature invalid", {
      event,
      reason: signature.reason,
      allow_unsigned: ALLOW_UNSIGNED,
      headers: debugHeaders,
    });
  }

  const logId = await logWebhookAttempt(supabase, {
    event,
    payload,
    signatureValid: signature.valid,
    errorMessage: signature.valid ? null : signature.reason,
    externalEventId: ids.eventId,
    externalPaymentId: ids.externalPaymentId,
    eventMetadata: {
      provider_status: status,
      order_id: ids.orderId,
      checkout_id: ids.checkoutId,
      pix_id: ids.pixId,
      debug_headers: debugHeaders,
      processed_unsigned: !signature.valid && ALLOW_UNSIGNED,
    },
  });

  if (!signature.valid && !ALLOW_UNSIGNED) {
    return new Response("invalid signature", { status: 401, headers: corsHeaders });
  }

  // Eventos do recipient (status_changed) e de transferências/saques
  // não estão atrelados a um order — tratam-se separadamente.
  const normalizedEvent = event.toLowerCase();
  if (
    normalizedEvent.startsWith("recipient.") ||
    normalizedEvent.startsWith("transfer.") ||
    normalizedEvent.startsWith("withdraw.")
  ) {
    try {
      await handleAccountEvent(supabase, normalizedEvent, payload);
      if (logId) {
        await supabase
          .from("payment_webhooks_log")
          .update({ processed: true, processed_at: new Date().toISOString() })
          .eq("id", logId);
      }
    } catch (e) {
      console.error("[pagarme-webhook] account event error", e);
      if (logId) {
        await supabase
          .from("payment_webhooks_log")
          .update({ error_message: (e as Error).message })
          .eq("id", logId);
      }
    }
    return new Response("ok", { headers: corsHeaders });
  }

  const order = await findOrder(supabase, payload);
  if (!order) {
    if (logId) {
      await supabase.from("payment_webhooks_log").update({
        error_message: "order not found",
      }).eq("id", logId);
    }
    return new Response("ok", { headers: corsHeaders });
  }

  const mapped = mapStatus(event, status);
  const update: Record<string, unknown> = {
    payment_gateway_provider: "pagarme",
    payment_external_charge_id: ids.externalPaymentId ?? order.payment_external_charge_id,
    payment_external_checkout_id: ids.checkoutId ?? order.payment_external_checkout_id,
    payment_external_pix_id: ids.pixId ?? order.payment_external_pix_id,
    payment_details: {
      ...((order.payment_details as Record<string, unknown> | null) ?? {}),
      provider_label: "Pagar.me",
      provider_status: status,
      last_webhook_event: event,
      last_webhook_at: new Date().toISOString(),
    },
  };

  if (mapped.payment_status) update.payment_status = mapped.payment_status;
  if (mapped.order_status && mapped.payment_status !== "awaiting_payment") update.status = mapped.order_status;
  if (mapped.timestampField && !order[mapped.timestampField as keyof typeof order]) {
    update[mapped.timestampField] = new Date().toISOString();
  }

  const { error: updateError } = await supabase.from("orders").update(update).eq("id", order.id);

  if (updateError) {
    if (logId) {
      await supabase.from("payment_webhooks_log").update({
        error_message: updateError.message,
      }).eq("id", logId);
    }

    return new Response("update failed", {
      status: 500,
      headers: corsHeaders,
    });
  }

  // ---------- Notificações WhatsApp (PIX pago / PIX falhou) ----------
  // Disparamos APENAS quando o pagamento é PIX, houve transição real de
  // status (anterior != novo) e há telefone do cliente. A idempotência
  // adicional do helper garante que retries do gateway não dupliquem.
  try {
    const previousStatus = order.payment_status as string | null;
    const newStatus = mapped.payment_status;
    const isPixOrder =
      order.payment_method === "pix" ||
      (order.payment_details as Record<string, unknown> | null)?.method === "pix" ||
      !!order.payment_external_pix_id;

    if (
      isPixOrder &&
      newStatus &&
      newStatus !== previousStatus &&
      order.customer_phone &&
      ["paid", "failed", "expired"].includes(newStatus)
    ) {
      const { data: restaurant } = await supabase
        .from("restaurants")
        .select("id, name, slug, payment_methods, public_base_url")
        .eq("id", order.restaurant_id)
        .maybeSingle();

      const baseUrl = (restaurant?.public_base_url || "https://tasty-tables-now.lovable.app")
        .toString()
        .trim()
        .replace(/\/+$/, "") || "https://tasty-tables-now.lovable.app";
      const trackingLink = restaurant?.slug
        ? `${baseUrl}/menu/${restaurant.slug}/pedido/${order.id}`
        : null;

      if (newStatus === "paid") {
        const message = buildPixPaidMessage({
          customerName: order.customer_name,
          orderNumber: order.order_number,
          totalAmount: Number(order.total_amount || 0),
          orderType: order.order_type,
          restaurantName: restaurant?.name || null,
          trackingLink,
        });
        const result = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone,
          customer_name: order.customer_name,
          message,
          message_type: "pix_paid",
          order_id: order.id,
          // 1 envio por pedido — replays do gateway não duplicam.
          idempotency_key: `pix_paid:${order.id}`,
        });
        console.info("[pagarme-webhook] WhatsApp PIX pago", {
          order_id: order.id,
          ok: result.ok,
          reason: result.reason,
        });
      } else {
        // failed ou expired
        const message = buildPixFailedMessage({
          customerName: order.customer_name,
          orderNumber: order.order_number,
          totalAmount: Number(order.total_amount || 0),
          reason: newStatus === "expired" ? "expired" : "failed",
          retryLink: trackingLink,
          restaurantName: restaurant?.name || null,
          acceptsCashOnDelivery: Array.isArray(
            (restaurant as Record<string, unknown> | null)?.payment_methods,
          )
            ? ((restaurant as Record<string, unknown>).payment_methods as string[])
              .some((m) => ["cash", "dinheiro", "money"].includes(String(m).toLowerCase()))
            : true,
        });
        const result = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone,
          customer_name: order.customer_name,
          message,
          message_type: newStatus === "expired" ? "pix_expired" : "pix_failed",
          order_id: order.id,
          // Inclui o status no key — se o pedido for "failed" e depois
          // marcado "expired", chega 1 mensagem de cada (cenário raro).
          idempotency_key: `pix_${newStatus}:${order.id}`,
        });
        console.info("[pagarme-webhook] WhatsApp PIX falha/expirou", {
          order_id: order.id,
          status: newStatus,
          ok: result.ok,
          reason: result.reason,
        });
      }
    }
  } catch (e) {
    console.warn("[pagarme-webhook] falha ao notificar WhatsApp", e);
  }

  // Sync payment_transactions row (refunds, chargebacks, status timestamps).
  try {
    const { data: existingTx } = await supabase
      .from("payment_transactions")
      .select("*")
      .eq("order_id", order.id)
      .eq("provider", "pagarme")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Tenta extrair a taxa real do gateway do payload do webhook. Eventos
    // charge.paid/captured trazem `last_transaction.fee` em centavos; eventos
    // de order trazem `charges[0].last_transaction.fee`. Persistir esse valor
    // permite mostrar o líquido REAL no dashboard do lojista.
    const chargeObj =
      (payload.charge as Record<string, unknown> | undefined) ||
      ((payload.data as Record<string, unknown> | undefined)?.charge as
        | Record<string, unknown>
        | undefined) ||
      ((((payload.data as Record<string, unknown> | undefined)?.charges as
        | Array<Record<string, unknown>>
        | undefined) || [])[0]) ||
      undefined;
    const lastTx = (chargeObj?.last_transaction as Record<string, unknown> | undefined) || undefined;
    const gatewayFeeCents = Number(lastTx?.fee ?? chargeObj?.fee ?? 0) || 0;
    const acquirerName = (lastTx?.acquirer_name as string | undefined) || null;

    const txUpdate: Record<string, unknown> = {
      external_charge_id: ids.externalPaymentId ?? existingTx?.external_charge_id ?? null,
      external_checkout_id: ids.checkoutId ?? existingTx?.external_checkout_id ?? null,
      external_pix_id: ids.pixId ?? existingTx?.external_pix_id ?? null,
      transaction_metadata: {
        ...((existingTx?.transaction_metadata as Record<string, unknown> | null) ?? {}),
        last_webhook_event: event,
        last_webhook_at: new Date().toISOString(),
        provider_status: status,
      },
    };

    if (mapped.transaction_status) {
      txUpdate.transaction_status = mapped.transaction_status;
    }

    // Atualiza fee + amount_net apenas quando o webhook traz fee real (>0)
    // ou quando ainda não tínhamos um valor persistido. Evita sobrescrever
    // com zero em eventos secundários (ex.: status_changed sem charge).
    if (gatewayFeeCents > 0 || (existingTx && Number(existingTx.gateway_fee_amount) === 0)) {
      const feeReais = gatewayFeeCents / 100;
      txUpdate.gateway_fee_amount = feeReais;
      const grossReais = Number(existingTx?.amount_gross ?? order.total_amount ?? 0);
      const platformFeeReais = Number(existingTx?.platform_fee_amount ?? 0);
      txUpdate.amount_net = Math.max(0, grossReais - platformFeeReais - feeReais);
      txUpdate.provider_fee_breakdown = {
        ...((existingTx?.provider_fee_breakdown as Record<string, unknown> | null) ?? {}),
        gateway_fee_cents: gatewayFeeCents,
        acquirer_name: acquirerName,
        synced_via: "webhook",
        synced_at: new Date().toISOString(),
      };
    }

    if (
      mapped.transaction_timestampField &&
      !existingTx?.[mapped.transaction_timestampField as keyof typeof existingTx]
    ) {
      txUpdate[mapped.transaction_timestampField] = new Date().toISOString();
    }

    if (existingTx) {
      const { error: txErr } = await supabase
        .from("payment_transactions")
        .update(txUpdate)
        .eq("id", existingTx.id);
      if (txErr) console.error("[pagarme-webhook] failed to update payment_transactions", txErr);
    } else if (mapped.transaction_status) {
      // Insert minimal row if cobrança chegou direto via webhook sem registro prévio.
      const { error: txErr } = await supabase.from("payment_transactions").insert({
        order_id: order.id,
        restaurant_id: order.restaurant_id,
        provider: "pagarme",
        amount_gross: Number(order.total_amount) || 0,
        amount_net: Number(order.total_amount) || 0,
        platform_fee_amount: 0,
        gateway_fee_amount: 0,
        payment_method: order.payment_method ?? null,
        transaction_status: mapped.transaction_status,
        split_snapshot: (order.payment_split_snapshot as Record<string, unknown> | null) ?? {},
        ...txUpdate,
      });
      if (txErr) console.error("[pagarme-webhook] failed to insert payment_transactions", txErr);
    }
  } catch (txCatch) {
    console.error("[pagarme-webhook] payment_transactions sync error", txCatch);
  }

  // ---------- Sincronizar com Caixa/PDV ----------
  // Quando um pagamento online é CONFIRMADO (paid), tentamos lançar
  // automaticamente um movimento de caixa do tipo "deposit" no caixa
  // ABERTO do restaurante. A unicidade é garantida pelo índice
  // (cash_register_id, order_id) — replays do webhook não duplicam.
  // Se não houver caixa aberto, ignoramos silenciosamente; o pagamento
  // continua refletido em payment_transactions/extrato Pagar.me.
  try {
    const previousStatus = (order.payment_status as string | null) ?? null;
    const newStatus = mapped.payment_status ?? null;
    if (newStatus === "paid" && previousStatus !== "paid") {
      const { data: openRegister } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("restaurant_id", order.restaurant_id)
        .eq("status", "open")
        .order("opened_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (openRegister?.id) {
        const reasonLabel = order.payment_method === "pix"
          ? `Venda online PIX • Pedido #${order.order_number}`
          : `Venda online cartão • Pedido #${order.order_number}`;

        const { error: cmErr } = await supabase.from("cash_movements").insert({
          cash_register_id: openRegister.id,
          order_id: order.id,
          type: "deposit",
          amount: Number(order.total_amount) || 0,
          category: "venda_online",
          source: "online_payment",
          reason: reasonLabel,
          operator_id: null,
        });
        if (cmErr && !/duplicate|unique/i.test(cmErr.message)) {
          console.error("[pagarme-webhook] cash_movement insert error", cmErr);
        }
      }
    }
  } catch (cashCatch) {
    console.error("[pagarme-webhook] cash sync error", cashCatch);
  }

  if (logId) {
    await supabase.from("payment_webhooks_log").update({
      processed: true,
      processed_at: new Date().toISOString(),
      order_id: order.id,
      restaurant_id: order.restaurant_id,
      external_payment_id: ids.externalPaymentId ?? null,
    }).eq("id", logId);
  }

  return new Response("ok", { headers: corsHeaders });
}

Deno.serve(async (req) => {
  const corsHeaders = getWebhookCorsHeaders();
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const rawBody = await req.text();
    return await processWebhook(rawBody, req);
  } catch (error) {
    console.error("[pagarme-webhook] unexpected error", error);
    return new Response(JSON.stringify({ error: "Unexpected webhook error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});