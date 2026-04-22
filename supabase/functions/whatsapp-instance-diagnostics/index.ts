import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function getAuthUser(req: Request) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
  } = await userClient.auth.getUser();

  return user ?? null;
}

async function isSuperAdmin(admin: ReturnType<typeof createClient>, userId: string) {
  const { data, error } = await admin.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  if (error) throw error;
  return !!data;
}

function getErrorMessage(payload: any, fallback: string) {
  return payload?.error || payload?.message || payload?.details || fallback;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    const user = await getAuthUser(req);
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allowed = await isSuperAdmin(admin, user.id);
    if (!allowed) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const restaurantId = typeof body.restaurant_id === "string" ? body.restaurant_id : "";
    if (!restaurantId) {
      return new Response(JSON.stringify({ error: "restaurant_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: integration, error: integrationError } = await admin
      .from("whatsapp_integrations")
      .select("restaurant_id, provider, provider_instance_id, provider_client_token, provider_token, connected_phone, display_phone_number, business_name")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (integrationError) throw integrationError;

    if (!integration?.provider_instance_id || !integration?.provider_client_token || !integration?.provider_token) {
      return new Response(JSON.stringify({
        error: "not_configured",
        message: "Integração ainda não preparada para este restaurante.",
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
    const headers = { "Client-Token": integration.provider_client_token };

    const [statusResponse, deviceResponse] = await Promise.all([
      fetch(`${baseUrl}/status`, { headers }),
      fetch(`${baseUrl}/device`, { headers }),
    ]);

    const statusData = await statusResponse.json().catch(() => null);
    const deviceData = await deviceResponse.json().catch(() => null);

    if (!statusResponse.ok && !deviceResponse.ok) {
      return new Response(JSON.stringify({
        error: "zapi_request_failed",
        message: getErrorMessage(statusData, getErrorMessage(deviceData, "Não foi possível validar a instância.")),
        status_response: statusData,
        device_response: deviceData,
      }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const statusConnected = !!statusData?.connected;
    const smartphoneConnected = !!statusData?.smartphoneConnected;
    const resolvedPhone = deviceData?.phone || deviceData?.phoneNumber || deviceData?.number || integration.connected_phone || integration.display_phone_number || null;
    const { data: lastEvent } = await admin
      .from("whatsapp_webhook_events")
      .select("event_type, event_status, payload_summary, created_at")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    return new Response(JSON.stringify({
      success: true,
      provider: integration.provider,
      restaurant_id: restaurantId,
      instance_id: integration.provider_instance_id,
      status_ok: statusResponse.ok,
      device_ok: deviceResponse.ok,
      connected: statusConnected,
      smartphone_connected: smartphoneConnected,
      resolved_phone: resolvedPhone,
      phone_source: deviceResponse.ok && resolvedPhone ? "zapi_device" : "integration_record",
      status: statusData,
      device: deviceData,
      integration: {
        business_name: integration.business_name,
        connected_phone: integration.connected_phone,
        display_phone_number: integration.display_phone_number,
      },
      last_event: lastEvent,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error(error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "internal" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});