import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
import { z } from "npm:zod@3.23.8";

const PayloadSchema = z.object({
  restaurant_id: z.string().uuid(),
  to_phone: z.string().min(8).max(20),
  template_name: z.string().max(100).optional().nullable(),
  variables: z.array(z.string().max(500)).max(20).optional(),
  order_id: z.string().uuid().nullable().optional(),
  message: z.string().max(4096).optional(),
  image_url: z.string().url().max(2048).nullable().optional(),
  caption: z.string().max(1024).nullable().optional(),
  message_type: z.string().max(40).optional(),
  log_only: z.boolean().optional(),
  source_id: z.string().max(120).nullable().optional(),
  customer_name: z.string().max(120).nullable().optional(),
}).strict();

const DEFAULT_COUNTRY_CODE = "55";

function normalizePhone(input: string) {
  const digits = String(input || "").replace(/\D/g, "");
  return digits.startsWith(DEFAULT_COUNTRY_CODE) ? digits : `${DEFAULT_COUNTRY_CODE}${digits}`;
}

async function getAuthedUser(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user } } = await userClient.auth.getUser();
  return user ?? null;
}

async function sendViaZApi(integration: any, body: { to_phone: string; message?: string; image_url?: string | null; caption?: string | null; }) {
  const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
  const headers = {
    "Content-Type": "application/json",
    "Client-Token": integration.provider_client_token,
  };
  const phone = normalizePhone(body.to_phone);
  const isImage = !!body.image_url;
  const endpoint = isImage ? "send-image" : "send-text";
  const payload = isImage
    ? { phone, image: body.image_url, caption: body.caption ?? undefined }
    : { phone, message: body.message || "" };

  const response = await fetch(`${baseUrl}/${endpoint}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => ({}));
  return { response, json, phone };
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const user = await getAuthedUser(req);
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const raw = await req.json().catch(() => null);
    const parsed = PayloadSchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ error: "invalid_payload", details: parsed.error.flatten() }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const body = parsed.data;
    const {
      restaurant_id,
      to_phone,
      template_name,
      variables = [],
      order_id = null,
      message,
      image_url = null,
      caption = null,
      message_type = "text",
      log_only = false,
      source_id = null,
      customer_name = null,
    } = body;

    const [{ data: rest }, { data: isSuperAdmin }] = await Promise.all([
      admin.from("restaurants").select("id,owner_id").eq("id", restaurant_id).maybeSingle(),
      admin.rpc("has_role", { _user_id: user.id, _role: "super_admin" }),
    ]);

    if (!rest || (rest.owner_id !== user.id && !isSuperAdmin)) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: integration } = await admin
      .from("whatsapp_integrations")
      .select("*")
      .eq("restaurant_id", restaurant_id)
      .maybeSingle();

    if (!integration || integration.provider !== "zapi" || !integration.provider_instance_id || !integration.provider_token || !integration.provider_client_token) {
      return new Response(JSON.stringify({ error: "not_connected", message: "A integração ainda não foi preparada pela equipe." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const statusCheck = await fetch(`https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}/status`, {
      headers: { "Client-Token": integration.provider_client_token },
    });
    const statusJson = await statusCheck.json().catch(() => ({}));
    const connected = !!statusJson?.connected;
    const smartphoneConnected = !!statusJson?.smartphoneConnected;

    await admin.from("whatsapp_integrations").update({
      connection_status: connected ? "connected" : (smartphoneConnected ? "awaiting_sync" : "pending_qr"),
      status: connected ? "connected" : "pending",
      last_status_at: new Date().toISOString(),
      last_error: statusCheck.ok ? null : (statusJson?.error || statusJson?.message || "Não foi possível validar a conexão antes do envio."),
    }).eq("restaurant_id", restaurant_id);

    if (!statusCheck.ok || !connected) {
      return new Response(JSON.stringify({ error: "not_connected", message: "Conecte o WhatsApp antes de enviar mensagens." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const finalMessage = typeof message === "string" && message.trim()
      ? message.trim()
      : (Array.isArray(variables) ? variables.join("\n") : "");

    if (!image_url && !finalMessage && !log_only) {
      return new Response(JSON.stringify({ error: "missing_message" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const sentAt = new Date().toISOString();
    let providerMessageId: string | null = null;
    let providerStatus = "queued";
    let rawResponse: unknown = null;
    let failure: { code?: string | null; message?: string | null } | null = null;
    const messageOrigin = order_id
      ? "order_status"
      : source_id
        ? (message_type || "automation")
        : "manual";

    if (!log_only) {
      const { response, json, phone } = await sendViaZApi(integration, {
        to_phone,
        message: finalMessage,
        image_url,
        caption,
      });
      rawResponse = json;

      if (!response.ok) {
        providerStatus = "failed";
        failure = {
          code: json?.error?.code?.toString?.() ?? null,
          message: json?.error ?? json?.message ?? JSON.stringify(json),
        };
        await admin.from("whatsapp_messages_log").insert({
          restaurant_id,
          to_phone: phone,
          template_name: template_name ?? null,
          payload: { ...body, origin: messageOrigin },
          status: "failed",
          provider_status: providerStatus,
          direction: "outbound",
          message_type: image_url ? "image" : message_type,
          media_url: image_url,
          caption,
          raw_response: rawResponse,
          failed_at: new Date().toISOString(),
          error_code: failure.code,
          error_message: failure.message,
          order_id,
        });
        return new Response(JSON.stringify({ error: "zapi_error", details: json }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      providerMessageId = json?.messageId || json?.zaapId || json?.id || null;
      providerStatus = "sent";
    }

    const normalizedPhone = normalizePhone(to_phone);
    const { data: logRow } = await admin.from("whatsapp_messages_log").insert({
      restaurant_id,
      to_phone: normalizedPhone,
      template_name: template_name ?? null,
      payload: { ...body, origin: messageOrigin },
      status: providerStatus,
      provider_status: providerStatus,
      provider_message_id: providerMessageId,
      direction: "outbound",
      message_type: image_url ? "image" : message_type,
      media_url: image_url,
      caption,
      raw_response: rawResponse,
      sent_at: sentAt,
      order_id,
    }).select("id").maybeSingle();

    await admin.from("customer_messages").insert({
      restaurant_id,
      customer_phone: normalizedPhone,
      customer_name,
      direction: "outbound",
      message_text: image_url ? (caption || finalMessage || "Imagem enviada") : finalMessage,
      message_type,
      source_id: source_id ?? logRow?.id ?? null,
      status: providerStatus,
      media_url: image_url ?? null,
      media_type: image_url ? "image" : null,
    });

    return new Response(JSON.stringify({ success: true, provider_message_id: providerMessageId, provider_status: providerStatus }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "internal_error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
