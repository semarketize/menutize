// Conecta o WhatsApp do restaurante usando credenciais da Z-API salvas no backend.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const GRAPH_VERSION = Deno.env.get("META_GRAPH_API_VERSION") || "v25.0";

    // Auth do usuário
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({} as any));
    const restaurant_id: string | undefined = body.restaurant_id;
    if (!restaurant_id) {
      return new Response(JSON.stringify({ error: "restaurant_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Garante ownership do restaurante
    const { data: rest } = await admin
      .from("restaurants")
      .select("id,name,owner_id")
      .eq("id", restaurant_id)
      .maybeSingle();
    if (!rest || rest.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const instance_id = body.instance_id || null;
    const client_token = body.client_token || null;
    const token = body.token || null;
    const connected_phone = body.connected_phone || null;
    const country_code = body.country_code || null;
    const area_code = body.area_code || null;
    const local_number = body.local_number || null;
    const qr_code_url = body.qr_code_url || null;
    const qr_code_base64 = body.qr_code_base64 || null;
    const connection_status = body.connection_status || (instance_id && client_token && token ? "connected" : "pending_qr");

    if (!instance_id || !client_token || !token) {
      return new Response(JSON.stringify({
        error: "missing_credentials",
        message: "Informe instance_id, token e client_token da Z-API.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const zapiHeaders = { "Client-Token": client_token };
    const zapiBaseUrl = `https://api.z-api.io/instances/${instance_id}/token/${token}`;

    const statusResponse = await fetch(`${zapiBaseUrl}/status`, { headers: zapiHeaders });
    const statusJson = await statusResponse.json().catch(() => ({}));
    const statusConnected = statusResponse.ok ? !!statusJson?.connected : false;
    const statusSmartphoneConnected = statusResponse.ok ? !!statusJson?.smartphoneConnected : false;

    let resolvedQrCodeBase64 = qr_code_base64;
    let resolvedQrCodeUrl = qr_code_url;
    let resolvedConnectionStatus = connection_status;

    if (!statusConnected) {
      const qrResponse = await fetch(`${zapiBaseUrl}/qr-code/image`, { headers: zapiHeaders });
      if (qrResponse.ok) {
        const rawQr = (await qrResponse.text()).trim().replace(/^"|"$/g, "");
        resolvedQrCodeBase64 = rawQr.startsWith("data:image") ? rawQr : `data:image/png;base64,${rawQr}`;
        resolvedQrCodeUrl = null;
      }
      resolvedConnectionStatus = statusSmartphoneConnected ? "awaiting_sync" : "pending_qr";
    } else {
      resolvedQrCodeBase64 = null;
      resolvedQrCodeUrl = null;
      resolvedConnectionStatus = "connected";
    }

    const { error: upsertErr } = await admin
      .from("whatsapp_integrations")
      .upsert({
        restaurant_id,
        provider: "zapi",
        provider_instance_id: instance_id,
        provider_client_token: client_token,
        provider_token: token,
        connected_phone,
        country_code,
        area_code,
        local_number,
        qr_code_url: resolvedQrCodeUrl,
        qr_code_base64: resolvedQrCodeBase64,
        display_phone_number: connected_phone,
        business_name: rest.name,
        connection_status: resolvedConnectionStatus,
        status: resolvedConnectionStatus === "connected" ? "connected" : "pending",
        last_error: statusJson?.error || null,
        connected_at: new Date().toISOString(),
        last_synced_at: new Date().toISOString(),
        last_status_at: new Date().toISOString(),
        webhook_url: `${SUPABASE_URL}/functions/v1/whatsapp-webhook`,
        phone_number_id: instance_id,
        access_token: token,
        waba_id: instance_id,
      }, { onConflict: "restaurant_id" });

    if (upsertErr) {
      console.error("Upsert error", upsertErr);
      return new Response(JSON.stringify({ error: "db_error", details: upsertErr.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      success: true,
      provider: "zapi",
      instance_id,
      connection_status: resolvedConnectionStatus,
      connected_phone,
      connected: statusConnected,
      smartphone_connected: statusSmartphoneConnected,
      qr_code_base64: resolvedQrCodeBase64,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "internal", message: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});