// Webhook público da Meta. GET = verificação. POST = eventos (delivery, read, replies).
// Valida assinatura HMAC SHA256 com META_APP_SECRET.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getWebhookCorsHeaders, webhookCorsPreflight } from "../_shared/cors.ts";

async function hmacSha256(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function resolveRestaurant(admin: any, payload: any) {
  const instanceId = payload?.instanceId || payload?.instance_id || payload?.instance?.id || payload?.data?.instanceId;
  if (instanceId) {
    const { data } = await admin
      .from("whatsapp_integrations")
      .select("restaurant_id")
      .eq("provider_instance_id", String(instanceId))
      .maybeSingle();
    if (data) return data.restaurant_id;
  }

  const phoneNumberId = payload?.phone_number_id || payload?.phoneNumberId || payload?.data?.phone_number_id || payload?.value?.metadata?.phone_number_id;
  if (phoneNumberId) {
    const { data } = await admin
      .from("whatsapp_integrations")
      .select("restaurant_id")
      .eq("phone_number_id", String(phoneNumberId))
      .maybeSingle();
    return data?.restaurant_id || null;
  }

  return null;
}

function extractText(payload: any) {
  return payload?.text?.message || payload?.text?.body || payload?.message || payload?.body || payload?.content || "";
}

function normalizePhone(value: unknown) {
  return typeof value === "string" ? value.replace(/\D/g, "") || value : null;
}

async function logWebhookEvent(admin: any, params: {
  restaurantId: string | null;
  eventType: string;
  direction?: string | null;
  eventStatus?: string | null;
  customerPhone?: string | null;
  sourceInstanceId?: string | null;
  payload: any;
  payloadSummary?: string | null;
}) {
  if (!params.restaurantId) return;

  await admin.from("whatsapp_webhook_events").insert({
    restaurant_id: params.restaurantId,
    provider: "zapi",
    event_type: params.eventType,
    direction: params.direction ?? null,
    event_status: params.eventStatus ?? null,
    customer_phone: params.customerPhone ?? null,
    payload: params.payload ?? {},
    payload_summary: params.payloadSummary ?? null,
    source_instance_id: params.sourceInstanceId ?? null,
  });
}

Deno.serve(async (req) => {
  const corsHeaders = getWebhookCorsHeaders();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const VERIFY_TOKEN = Deno.env.get("META_WHATSAPP_WEBHOOK_VERIFY_TOKEN") || "";
  const APP_SECRET = Deno.env.get("META_APP_SECRET") || "";
  const admin = createClient(SUPABASE_URL, SERVICE_KEY);

  // Fail closed: without APP_SECRET we cannot validate Meta HMAC signatures,
  // so accepting POSTs would let any caller forge inbound events.
  if (req.method === "POST" && !APP_SECRET) {
    console.error("[whatsapp-webhook] META_APP_SECRET not configured — rejecting POST");
    return new Response("service misconfigured", { status: 503, headers: corsHeaders });
  }

  // GET: verificação Meta
  if (req.method === "GET") {
    const url = new URL(req.url);
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token === VERIFY_TOKEN) {
      return new Response(challenge || "", { status: 200 });
    }
    return new Response("forbidden", { status: 403 });
  }

  // POST: eventos
  try {
    const raw = await req.text();
    const sig = req.headers.get("x-hub-signature-256") || "";
    if (!sig.startsWith("sha256=")) {
      console.warn("Missing x-hub-signature-256 header");
      return new Response("forbidden", { status: 403 });
    }
    const expected = await hmacSha256(APP_SECRET, raw);
    if (expected !== sig.replace("sha256=", "")) {
      console.warn("Bad signature");
      return new Response("forbidden", { status: 403 });
    }

    const data = JSON.parse(raw);

    if (!data?.entry) {
      const restaurantId = await resolveRestaurant(admin, data);
      const providerMessageId = data?.messageId || data?.message_id || data?.id || data?.data?.id || null;
      const status = data?.status || data?.messageStatus || data?.event || data?.type || null;
      const fromPhone = data?.phone || data?.from || data?.data?.phone || data?.data?.from || null;
      const text = extractText(data);
      const fromMe = !!(data?.fromMe || data?.isFromMe || data?.data?.fromMe);
      const normalizedPhone = normalizePhone(fromPhone);

      await logWebhookEvent(admin, {
        restaurantId,
        eventType: String(status || data?.type || "event"),
        direction: fromMe ? "outbound" : (text ? "inbound" : null),
        eventStatus: status ? String(status) : null,
        customerPhone: normalizedPhone,
        sourceInstanceId: data?.instanceId || data?.instance_id || data?.instance?.id || data?.data?.instanceId || null,
        payload: data,
        payloadSummary: text || data?.message || data?.error || data?.reason || null,
      });

      if (restaurantId && providerMessageId && status) {
        const fields: Record<string, any> = {
          provider_status: String(status),
          status: String(status),
        };
        if (String(status).includes("deliver")) fields.delivered_at = new Date().toISOString();
        if (String(status).includes("read")) fields.read_at = new Date().toISOString();
        if (String(status).includes("fail") || String(status).includes("error")) {
          fields.failed_at = new Date().toISOString();
          fields.error_message = data?.error || data?.reason || data?.message || null;
        }
        await admin.from("whatsapp_messages_log").update(fields).eq("provider_message_id", providerMessageId);
      }

      if (restaurantId && fromPhone && text && !fromMe) {
        await admin.from("customer_messages").insert({
          restaurant_id: restaurantId,
          customer_phone: normalizedPhone || String(fromPhone),
          customer_name: data?.senderName || data?.pushName || data?.contact?.name || null,
          direction: "inbound",
          message_type: "whatsapp",
          message_text: String(text),
          status: "received",
        });
        await maybeOptOut(admin, restaurantId, normalizedPhone || String(fromPhone), String(text), "whatsapp_webhook_legacy");
      }

      return new Response("ok", { status: 200 });
    }

    for (const entry of data.entry || []) {
      for (const change of entry.changes || []) {
        const value = change.value || {};
        // Status updates
        for (const st of value.statuses || []) {
          const fields: Record<string, any> = { status: st.status };
          const ts = st.timestamp ? new Date(parseInt(st.timestamp) * 1000).toISOString() : new Date().toISOString();
          const restaurantId = await resolveRestaurant(admin, { phone_number_id: value?.metadata?.phone_number_id, instanceId: value?.metadata?.display_phone_number });
          await logWebhookEvent(admin, {
            restaurantId,
            eventType: "status_update",
            direction: "outbound",
            eventStatus: st.status,
            customerPhone: normalizePhone(st.recipient_id || st.id),
            sourceInstanceId: value?.metadata?.phone_number_id || null,
            payload: st,
            payloadSummary: st.errors?.[0]?.message || st.status,
          });
          if (st.status === "delivered") fields.delivered_at = ts;
          if (st.status === "read") fields.read_at = ts;
          if (st.status === "failed") {
            fields.failed_at = ts;
            fields.error_message = st.errors?.[0]?.message || null;
            fields.error_code = st.errors?.[0]?.code?.toString() || null;
          }
          await admin.from("whatsapp_messages_log").update(fields).eq("meta_message_id", st.id);
        }
        // Inbound messages — opcional: salva em customer_messages
        for (const msg of value.messages || []) {
          if (msg.type !== "text") continue;
          const phoneNumberId = value?.metadata?.phone_number_id;
          if (!phoneNumberId) continue;
          const { data: integ } = await admin.from("whatsapp_integrations")
            .select("restaurant_id").eq("phone_number_id", phoneNumberId).maybeSingle();
          if (!integ) continue;
          await logWebhookEvent(admin, {
            restaurantId: integ.restaurant_id,
            eventType: "incoming_message",
            direction: "inbound",
            eventStatus: "received",
            customerPhone: normalizePhone(msg.from),
            sourceInstanceId: phoneNumberId,
            payload: msg,
            payloadSummary: msg.text?.body || null,
          });
          await admin.from("customer_messages").insert({
            restaurant_id: integ.restaurant_id,
            customer_phone: normalizePhone(msg.from) || msg.from,
            customer_name: value?.contacts?.[0]?.profile?.name || null,
            direction: "inbound",
            message_type: "whatsapp",
            message_text: msg.text?.body || "",
            status: "received",
          });
          await maybeOptOut(
            admin,
            integ.restaurant_id,
            normalizePhone(msg.from) || msg.from,
            msg.text?.body || "",
            "whatsapp_cloud_webhook",
          );
        }
      }
    }
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error(e);
    return new Response("error", { status: 500 });
  }
});

// ============= OPT-OUT AUTOMÁTICO =============
const OPTOUT_KEYWORDS = [
  "parar", "sair", "stop", "cancelar", "remover", "descadastrar",
  "nao quero", "não quero", "para de mandar", "pare de mandar",
];

async function maybeOptOut(
  admin: any,
  restaurantId: string,
  phone: string,
  text: string,
  source: string,
) {
  if (!restaurantId || !phone || !text) return;
  const lower = text.toLowerCase().trim();
  const matched = OPTOUT_KEYWORDS.find(
    (kw) => lower === kw || lower.startsWith(kw + " ") || lower.endsWith(" " + kw),
  );
  if (!matched) return;

  await admin.from("whatsapp_opt_outs").upsert(
    {
      restaurant_id: restaurantId,
      customer_phone: phone,
      reason: "keyword_stop",
      notes: `via ${source}: "${lower.slice(0, 180)}"`,
    },
    { onConflict: "restaurant_id,customer_phone" },
  );

  await admin
    .from("whatsapp_send_queue")
    .update({ status: "skipped_optout", last_error: "customer_opted_out" })
    .eq("restaurant_id", restaurantId)
    .eq("to_phone", phone)
    .eq("status", "queued");
}
