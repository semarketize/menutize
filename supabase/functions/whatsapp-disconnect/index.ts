import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function nowIso() {
  return new Date().toISOString();
}

async function getAuthUser(req: Request) {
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

async function canManageRestaurant(admin: ReturnType<typeof createClient>, userId: string, restaurantId: string) {
  const [{ data: restaurant }, { data: isSuperAdmin }] = await Promise.all([
    admin.from("restaurants").select("owner_id").eq("id", restaurantId).maybeSingle(),
    admin.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);

  return !!restaurant && (restaurant.owner_id === userId || !!isSuperAdmin);
}

async function fetchJsonSafe(response: Response) {
  return await response.json().catch(() => null);
}

function extractProviderMessage(payload: any, fallback: string) {
  if (typeof payload?.message === "string" && payload.message.trim()) return payload.message;
  if (typeof payload?.error === "string" && payload.error.trim()) return payload.error;
  if (typeof payload?.details === "string" && payload.details.trim()) return payload.details;
  return fallback;
}

async function fetchZApiStatus(integration: any) {
  const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
  const headers = { "Client-Token": integration.provider_client_token, "Content-Type": "application/json" };

  const [statusResponse, deviceResponse] = await Promise.all([
    fetch(`${baseUrl}/status`, { headers }),
    fetch(`${baseUrl}/device`, { headers }),
  ]);

  const statusJson = await fetchJsonSafe(statusResponse);
  const deviceJson = await fetchJsonSafe(deviceResponse);

  if (!statusResponse.ok) {
    return {
      ok: false,
      error: extractProviderMessage(statusJson, "Não foi possível consultar o status atual da instância."),
      status_code: statusResponse.status,
      status_payload: statusJson,
      device_payload: deviceJson,
    };
  }

  const connected = !!statusJson?.connected;
  const smartphoneConnected = !!statusJson?.smartphoneConnected;
  const connectionStatus = connected ? "connected" : smartphoneConnected ? "awaiting_sync" : "pending_qr";
  const connectedPhone = connected
    ? deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || null
    : null;

  return {
    ok: true,
    connected,
    smartphone_connected: smartphoneConnected,
    connection_status: connectionStatus,
    connected_phone: connectedPhone,
    display_phone_number: connectedPhone,
    status_payload: statusJson,
    device_payload: deviceJson,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);
    const user = await getAuthUser(req);

    if (!user) {
      return jsonResponse({ error: "unauthorized" }, 401);
    }

    const { restaurant_id } = await req.json().catch(() => ({}));
    if (!restaurant_id) {
      return jsonResponse({ error: "restaurant_id required" }, 400);
    }

    const allowed = await canManageRestaurant(admin, user.id, restaurant_id);
    if (!allowed) {
      return jsonResponse({ error: "forbidden" }, 403);
    }

    const { data: integration } = await admin
      .from("whatsapp_integrations")
      .select("*")
      .eq("restaurant_id", restaurant_id)
      .maybeSingle();

    if (!integration) {
      return jsonResponse({ error: "not_configured", message: "Nenhum canal foi configurado para este restaurante." }, 400);
    }

    const provider = integration.provider || (integration.phone_number_id ? "meta_cloud" : "zapi");

    if (provider === "meta_cloud") {
      const { error } = await admin.from("whatsapp_integrations").update({
        connection_status: "disconnected",
        status: "disconnected",
        last_error: null,
        connected_phone: null,
        display_phone_number: null,
        last_status_at: nowIso(),
        last_synced_at: nowIso(),
      }).eq("restaurant_id", restaurant_id);

      if (error) {
        return jsonResponse({ error: "db_error", message: error.message }, 500);
      }

      return jsonResponse({
        success: true,
        provider_disconnected: true,
        connected: false,
        connection_status: "disconnected",
        last_error: null,
        info_message: "Canal oficial da Meta marcado como desconectado neste painel.",
      }, 200);
    }

    if (!integration?.provider_instance_id || !integration?.provider_token || !integration?.provider_client_token) {
      return jsonResponse({
        error: "not_configured",
        message: "A instância ainda não possui credenciais válidas para desconexão.",
      }, 400);
    }

    const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
    const headers = { "Client-Token": integration.provider_client_token, "Content-Type": "application/json" };

    const disconnectResponse = await fetch(`${baseUrl}/disconnect`, { method: "GET", headers });
    const disconnectPayload = await fetchJsonSafe(disconnectResponse);

    if (!disconnectResponse.ok) {
      const message = extractProviderMessage(disconnectPayload, "O provedor recusou a desconexão da instância.");

      await admin.from("whatsapp_integrations").update({
        connection_status: "error",
        status: "error",
        last_error: message,
        last_status_at: nowIso(),
        last_synced_at: nowIso(),
      }).eq("restaurant_id", restaurant_id);

      return jsonResponse({
        error: "provider_disconnect_failed",
        message,
        success: false,
        provider_disconnected: false,
        connected: true,
        connection_status: integration.connection_status || "connected",
        last_error: message,
        info_message: null,
      }, 502);
    }

    let confirmedStatus = null;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      confirmedStatus = await fetchZApiStatus(integration);
      if (!confirmedStatus.ok || !confirmedStatus.connected) break;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    if (!confirmedStatus?.ok) {
      const message = confirmedStatus?.error || "Não foi possível confirmar o novo status da instância após a desconexão.";

      await admin.from("whatsapp_integrations").update({
        connection_status: "error",
        status: "error",
        last_error: message,
        last_status_at: nowIso(),
        last_synced_at: nowIso(),
      }).eq("restaurant_id", restaurant_id);

      return jsonResponse({
        error: "provider_status_check_failed",
        message,
        success: false,
        provider_disconnected: false,
        connected: true,
        connection_status: integration.connection_status || "connected",
        last_error: message,
        info_message: null,
      }, 502);
    }

    if (confirmedStatus.connected) {
      const message = "A instância ainda aparece como conectada no provedor. Tente novamente em alguns segundos.";

      await admin.from("whatsapp_integrations").update({
        connection_status: confirmedStatus.connection_status,
        status: confirmedStatus.connected ? "connected" : "pending",
        connected_phone: confirmedStatus.connected_phone,
        display_phone_number: confirmedStatus.display_phone_number,
        last_error: message,
        last_status_at: nowIso(),
        last_synced_at: nowIso(),
      }).eq("restaurant_id", restaurant_id);

      return jsonResponse({
        error: "provider_disconnect_failed",
        message,
        success: false,
        provider_disconnected: false,
        connected: true,
        connection_status: confirmedStatus.connection_status,
        last_error: message,
        info_message: null,
      }, 409);
    }

    const { error } = await admin.from("whatsapp_integrations").update({
      connection_status: confirmedStatus.connection_status,
      status: "disconnected",
      qr_code_url: null,
      qr_code_base64: null,
      qr_expires_at: null,
      connected_phone: null,
      display_phone_number: null,
      connected_at: integration.connected_at,
      last_error: null,
      last_status_at: nowIso(),
      last_synced_at: nowIso(),
    }).eq("restaurant_id", restaurant_id);

    if (error) {
      return jsonResponse({ error: "db_error", message: error.message }, 500);
    }

    return jsonResponse({
      success: true,
      provider_disconnected: true,
      connected: false,
      connection_status: confirmedStatus.connection_status,
      last_error: null,
      info_message: "Sessão desconectada com sucesso na Z-API.",
    }, 200);
  } catch (e) {
    console.error("[whatsapp-disconnect] internal", e);
    return jsonResponse({ error: "internal", message: String(e) }, 500);
  }
});
