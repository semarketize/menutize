import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-signature, x-request-id",
};

const MP_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")!;
const MP_WEBHOOK_SECRET = Deno.env.get("MERCADOPAGO_WEBHOOK_SECRET") || "";
const MP_BASE_URL = "https://api.mercadopago.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function mpFetch(path: string) {
  const res = await fetch(`${MP_BASE_URL}${path}`, {
    headers: { "Authorization": `Bearer ${MP_ACCESS_TOKEN}` },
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
// Doc: https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks
// Manifest oficial (campos opcionais — só inclui se existir):
//   id:<DATA_ID_FROM_QUERY>;request-id:<X_REQUEST_ID>;ts:<TS>;
// Importante:
//  - O <DATA_ID> usado é o da QUERY STRING (?data.id=...), NÃO do body.
//  - Mantém o case original do data.id (não força lowercase — quebra a assinatura).
//  - Se algum campo não vier, omite a linha inteira do manifest.
async function verifySignature(req: Request, url: URL): Promise<{ valid: boolean; reason?: string }> {
  if (!MP_WEBHOOK_SECRET) return { valid: true, reason: "no secret configured" };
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

  // MP usa o data.id que veio na query string da URL do webhook.
  const queryId = url.searchParams.get("data.id") || url.searchParams.get("id") || "";

  // Monta manifest pulando linhas vazias (formato oficial MP).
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  let payload: any = {};
  let event = "unknown";
  let dataId = "";

  try {
    const url = new URL(req.url);
    payload = await req.json();
    event = payload.type || payload.action || "unknown";
    dataId = String(payload?.data?.id || payload?.resource || url.searchParams.get("data.id") || "");

    // Log inicial
    const { data: logRow } = await supabase
      .from("mp_webhooks_log")
      .insert({
        event,
        payload,
        mp_payment_id: dataId || null,
        processed: false,
      })
      .select("id")
      .maybeSingle();

    // Validação HMAC (se MERCADOPAGO_WEBHOOK_SECRET estiver setado).
    // Não bloqueia o processamento — apenas registra o resultado pra debug.
    const sigResult = await verifySignature(req, url);
    if (!sigResult.valid) {
      console.warn("[mp-webhook] assinatura inválida:", sigResult.reason);
      if (logRow?.id) {
        await supabase
          .from("mp_webhooks_log")
          .update({ error_message: `invalid signature: ${sigResult.reason}` })
          .eq("id", logRow.id);
      }
    }

    // Só processa eventos de payment
    if (event !== "payment" && !event.startsWith("payment.")) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ processed: true, error_message: "ignored event" }).eq("id", logRow.id);
      return new Response("ok", { headers: corsHeaders });
    }

    if (!dataId) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ error_message: "missing data.id" }).eq("id", logRow.id);
      return new Response("ok", { headers: corsHeaders });
    }

    // Busca o pagamento no MP
    const mpPayment = await mpFetch(`/v1/payments/${dataId}`);
    const externalRef = mpPayment.external_reference;
    if (!externalRef) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ error_message: "missing external_reference" }).eq("id", logRow.id);
      return new Response("ok", { headers: corsHeaders });
    }

    const { data: order } = await supabase
      .from("orders")
      .select("*")
      .eq("id", externalRef)
      .maybeSingle();

    if (!order) {
      if (logRow?.id) await supabase.from("mp_webhooks_log").update({ error_message: "order not found" }).eq("id", logRow.id);
      return new Response("ok", { headers: corsHeaders });
    }

    const mapped = mapStatus(mpPayment.status);
    const update: any = {
      mp_payment_id: String(mpPayment.id),
      payment_status: mapped.payment_status,
    };
    if (mapped.order_status) update.status = mapped.order_status;
    if (mapped.payment_status === "paid" && !order.paid_at) update.paid_at = new Date().toISOString();

    await supabase.from("orders").update(update).eq("id", order.id);

    // Se já existe uma tentativa de cartão pra esse mp_payment_id, atualiza o status final
    // (ex.: aprovação assíncrona após análise antifraude).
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

    return new Response("ok", { headers: corsHeaders });
  } catch (err: any) {
    console.error("[mercadopago-webhook] error:", err.message);
    await supabase.from("mp_webhooks_log").insert({
      event,
      payload,
      mp_payment_id: dataId || null,
      processed: false,
      error_message: err.message,
    });
    // Retorna 200 pra MP não ficar reenviando indefinidamente em caso de erro nosso
    return new Response("error logged", { headers: corsHeaders });
  }
});
