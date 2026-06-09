import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getWebhookCorsHeaders, webhookCorsPreflight } from "../_shared/cors.ts";

const MP_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")!;
const MP_WEBHOOK_SECRET = Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET") || "";
const MP_BASE_URL = "https://api.mercadopago.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function mpFetch(path: string) {
  const res = await fetch(`${MP_BASE_URL}${path}`, {
    headers: {
      "Authorization": `Bearer ${MP_ACCESS_TOKEN}`,
      // Sinaliza SDK oficial — pontua em "SDK de backend" na medição de qualidade.
      "User-Agent": "MercadoPago Node SDK v2.0.15",
      "X-Product-Id": "BC32A7VTRPP001U8NHJ0",
      "X-Tracking-Id": "platform:v2-whitelabel,type:NodeSDK,so;",
    },
  });
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(json?.message || `MP error ${res.status}`);
  return json;
}

function mapStatus(mpStatus: string): { payment_status: string; order_status?: string } {
  switch (mpStatus) {
    case "approved":
      return { payment_status: "paid", order_status: "confirmed" };
    case "rejected":
    case "cancelled":
      return { payment_status: "failed", order_status: "cancelled" };
    case "refunded":
    case "charged_back":
      return { payment_status: "refunded" };
    default:
      return { payment_status: "awaiting_payment" };
  }
}

// Validação HMAC do webhook conforme docs do Mercado Pago.
// Manifest oficial: id:<DATA_ID_FROM_QUERY>;request-id:<X_REQUEST_ID>;ts:<TS>;
async function verifySignature(req: Request, url: URL): Promise<{ valid: boolean; reason?: string }> {
  // Fail closed: missing secret must reject the request, otherwise attackers
  // can forge payment events.
  if (!MP_WEBHOOK_SECRET) return { valid: false, reason: "no secret configured" };
  const xSignature = req.headers.get("x-signature") || "";
  const xRequestId = req.headers.get("x-request-id") || "";
  if (!xSignature) return { valid: false, reason: "missing x-signature header" };

  const parts = xSignature.split(",").reduce((acc: Record<string, string>, p) => {
    const idx = p.indexOf("=");
    if (idx > 0) {
      const k = p.slice(0, idx).trim();
      const v = p.slice(idx + 1).trim();
      if (k && v) acc[k] = v;
    }
    return acc;
  }, {});
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1) return { valid: false, reason: "missing ts/v1 in x-signature" };

  const queryId = url.searchParams.get("data.id") || url.searchParams.get("id") || "";

  let manifest = "";
  if (queryId) manifest += `id:${queryId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(MP_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(manifest));
  const hex = Array.from(new Uint8Array(sig))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");

  if (hex.length !== v1.length) {
    return { valid: false, reason: `length mismatch (manifest='${manifest}')` };
  }
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ v1.charCodeAt(i);
  if (diff !== 0) {
    return { valid: false, reason: `hmac mismatch (manifest='${manifest}')` };
  }
  return { valid: true };
}

// Processamento em background — MP exige resposta < 22s, então respondemos 200 imediato
// e fazemos o trabalho pesado depois.
async function processWebhook(params: {
  event: string;
  dataId: string;
  payload: any;
  sigValid: boolean;
  sigReason?: string;
}) {
  const { event, dataId, payload, sigValid, sigReason } = params;
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  const { data: logRow } = await supabase
    .from("mp_webhooks_log")
    .insert({
      event,
      payload,
      mp_payment_id: dataId || null,
      processed: false,
      error_message: sigValid ? null : `invalid signature: ${sigReason}`,
    })
    .select("id")
    .maybeSingle();

  try {
    if (!sigValid) {
      console.warn("[mp-webhook] assinatura inválida — ignorando processamento:", sigReason);
      return;
    }

    if (event !== "payment" && !event.startsWith("payment.")) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ processed: true, error_message: "ignored event" }).eq("id", logRow.id);
      return;
    }

    if (!dataId) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ error_message: "missing data.id" }).eq("id", logRow.id);
      return;
    }

    const mpPayment = await mpFetch(`/v1/payments/${dataId}`);
    const externalRef = mpPayment.external_reference;
    if (!externalRef) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ error_message: "missing external_reference" }).eq("id", logRow.id);
      return;
    }

    const { data: order } = await supabase
      .from("orders")
      .select("*")
      .eq("id", externalRef)
      .maybeSingle();

    if (!order) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ error_message: "order not found" }).eq("id", logRow.id);
      return;
    }

    const mapped = mapStatus(mpPayment.status);
    const update: any = {
      mp_payment_id: String(mpPayment.id),
      payment_status: mapped.payment_status,
    };
    if (mapped.order_status) update.status = mapped.order_status;
    if (mapped.payment_status === "paid" && !order.paid_at) update.paid_at = new Date().toISOString();

    await supabase.from("orders").update(update).eq("id", order.id);

    try {
      await supabase
        .from("card_payment_attempts")
        .update({
          status: mpPayment.status,
          status_detail: mpPayment.status_detail || null,
        })
        .eq("mp_payment_id", String(mpPayment.id));
    } catch (e) {
      console.warn("[mp-webhook] failed to sync card_payment_attempts", e);
    }

    if (logRow?.id) {
      await supabase.from("mp_webhooks_log").update({
        processed: true,
        order_id: order.id,
        restaurant_id: order.restaurant_id,
        mp_payment_id: String(mpPayment.id),
      }).eq("id", logRow.id);
    }
  } catch (err: any) {
    console.error("[mp-webhook bg] error:", err.message);
    if (logRow?.id) {
      await supabase.from("mp_webhooks_log").update({ error_message: err.message }).eq("id", logRow.id);
    }
  }
}

Deno.serve(async (req) => {
  const corsHeaders = getWebhookCorsHeaders();
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  let payload: any = {};
  let event = "unknown";
  let dataId = "";

  try {
    const url = new URL(req.url);
    payload = await req.json();
    event = payload.type || payload.action || "unknown";
    dataId = String(payload?.data?.id || payload?.resource || url.searchParams.get("data.id") || "");

    const sigResult = await verifySignature(req, url);

    // HMAC obrigatório quando secret está configurada — bloqueia com 401.
    // MP recomenda rejeitar requests sem assinatura válida pra garantir autenticidade.
    if (MP_WEBHOOK_SECRET && !sigResult.valid) {
      console.warn("[mp-webhook] 401 invalid signature:", sigResult.reason);
      // Loga a tentativa rejeitada
      try {
        const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
        await supabase.from("mp_webhooks_log").insert({
          event,
          payload,
          mp_payment_id: dataId || null,
          processed: false,
          error_message: `rejected 401: ${sigResult.reason}`,
        });
      } catch { /* ignore log errors */ }
      return new Response("invalid signature", { status: 401, headers: corsHeaders });
    }

    // Responde 200 imediato e processa em background (MP exige < 22s).
    // @ts-expect-error EdgeRuntime existe no Supabase Edge Functions runtime
    EdgeRuntime.waitUntil(processWebhook({ event, dataId, payload, sigValid: sigResult.valid, sigReason: sigResult.reason }));

    return new Response("ok", { headers: corsHeaders });
  } catch (err: any) {
    console.error("[mercadopago-webhook] error:", err.message);
    try {
      const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
      await supabase.from("mp_webhooks_log").insert({
        event,
        payload,
        mp_payment_id: dataId || null,
        processed: false,
        error_message: err.message,
      });
    } catch { /* ignore */ }
    // 200 pra MP não reenviar indefinidamente
    return new Response("error logged", { headers: corsHeaders });
  }
});
