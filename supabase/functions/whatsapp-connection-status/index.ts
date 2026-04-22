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

  const { data: { user } } = await userClient.auth.getUser();
  return user ?? null;
}

async function canManageRestaurant(admin: ReturnType<typeof createClient>, userId: string, restaurantId: string) {
  const [{ data: restaurant }, { data: isSuperAdmin }] = await Promise.all([
    admin.from("restaurants").select("id, owner_id").eq("id", restaurantId).maybeSingle(),
    admin.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);

  return !!restaurant && (restaurant.owner_id === userId || !!isSuperAdmin);
}

async function fetchZApiStatus(integration: any) {
  if (!integration?.provider_instance_id || !integration?.provider_token || !integration?.provider_client_token) {
    return {
      connected: false,
      connection_status: "not_configured",
      smartphone_connected: false,
      qr_code_base64: null,
      qr_code_url: null,
      last_error: null,
      updated_fields: null,
    };
  }

  const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
  const headers = { "Client-Token": integration.provider_client_token };

  const [statusResponse, deviceResponse] = await Promise.all([
    fetch(`${baseUrl}/status`, { headers }),
    fetch(`${baseUrl}/device`, { headers }),
  ]);
  const statusJson = await statusResponse.json().catch(() => ({}));
  const deviceJson = await deviceResponse.json().catch(() => ({}));
  const statusMessage = typeof statusJson?.message === "string"
    ? statusJson.message
    : typeof statusJson?.error === "string"
      ? statusJson.error
      : null;
  if (!statusResponse.ok) {
    return {
      connected: false,
      connection_status: "error",
      smartphone_connected: false,
      qr_code_base64: integration?.qr_code_base64 || null,
      qr_code_url: integration?.qr_code_url || null,
        last_error: statusMessage || "Não foi possível consultar o status da instância.",
      updated_fields: {
        connection_status: "error",
        status: "error",
          last_error: statusMessage || "Não foi possível consultar o status da instância.",
        last_status_at: new Date().toISOString(),
      },
    };
  }

  const connected = !!statusJson?.connected;
  const smartphoneConnected = !!statusJson?.smartphoneConnected;
  const connectionStatus = connected
    ? "connected"
    : (smartphoneConnected ? "awaiting_sync" : "pending_qr");

  let qrCodeBase64 = integration?.qr_code_base64 || null;
  let qrCodeUrl = integration?.qr_code_url || null;
  let qrExpiresAt = integration?.qr_expires_at || null;
  let resolvedLastError: string | null = null;
  const infoMessage = connected && /already connected/i.test(statusMessage || "")
    ? statusMessage
    : null;

  if (!connected) {
    const qrResponse = await fetch(`${baseUrl}/qr-code/image`, { headers });
    if (qrResponse.ok) {
      const rawQr = await qrResponse.text();
      const qrPayload = rawQr.trim().replace(/^"|"$/g, "");
      qrCodeBase64 = qrPayload.startsWith("data:image") ? qrPayload : `data:image/png;base64,${qrPayload}`;
      qrCodeUrl = null;
      qrExpiresAt = new Date(Date.now() + 60 * 1000).toISOString();
    } else {
      const qrJson = await qrResponse.json().catch(() => ({}));
      resolvedLastError = qrJson?.error || qrJson?.message || "Não foi possível gerar o QR Code da instância.";
      return {
        connected: false,
        connection_status: "error",
        smartphone_connected: false,
        qr_code_base64: integration?.qr_code_base64 || null,
        qr_code_url: integration?.qr_code_url || null,
        last_error: resolvedLastError,
        info_message: null,
        updated_fields: {
          connection_status: "error",
          status: "error",
          last_error: resolvedLastError,
          last_status_at: new Date().toISOString(),
        },
      };
    }
  } else {
    qrCodeBase64 = null;
    qrCodeUrl = null;
    qrExpiresAt = null;
  }

  const updatedFields = {
    connection_status: connectionStatus,
    status: connected ? "connected" : "pending",
    qr_code_base64: qrCodeBase64,
    qr_code_url: qrCodeUrl,
    qr_expires_at: qrExpiresAt,
    last_error: resolvedLastError,
    last_status_at: new Date().toISOString(),
    connected_at: connected ? new Date().toISOString() : integration?.connected_at,
    connected_phone: connected
      ? (deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration?.connected_phone || null)
      : integration?.connected_phone,
    display_phone_number: connected
      ? (deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration?.display_phone_number || null)
      : integration?.display_phone_number,
    last_synced_at: new Date().toISOString(),
  };

  return {
    connected,
    connection_status: connectionStatus,
    smartphone_connected: smartphoneConnected,
    qr_code_base64: qrCodeBase64,
    qr_code_url: qrCodeUrl,
    last_error: resolvedLastError,
    info_message: infoMessage,
    webhook_configured: !!integration?.webhook_url,
    device: deviceJson,
    phone_source: connected ? "zapi_device" : "integration_record",
    updated_fields: updatedFields,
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
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const restaurantId = body.restaurant_id as string | undefined;
    if (!restaurantId) {
      return new Response(JSON.stringify({ error: "restaurant_id required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const allowed = await canManageRestaurant(admin, user.id, restaurantId);
    if (!allowed) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: integration } = await admin
      .from("whatsapp_integrations")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!integration || !integration.provider_instance_id || !integration.provider_client_token || !integration.provider_token) {
      return new Response(JSON.stringify({
        connected: false,
        connection_status: "not_configured",
        can_send_messages: false,
        can_use_automation: false,
        integration: integration ?? null,
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const statusPayload = await fetchZApiStatus(integration);

    if (statusPayload.updated_fields) {
      await admin
        .from("whatsapp_integrations")
        .update(statusPayload.updated_fields)
        .eq("restaurant_id", restaurantId);
    }

    const mergedIntegration = {
      ...integration,
      ...(statusPayload.updated_fields || {}),
    };

    return new Response(JSON.stringify({
      connected: statusPayload.connected,
      connection_status: statusPayload.connection_status,
      smartphone_connected: statusPayload.smartphone_connected,
      qr_code_base64: statusPayload.qr_code_base64,
      qr_code_url: statusPayload.qr_code_url,
      last_error: statusPayload.last_error,
      info_message: statusPayload.info_message ?? null,
      webhook_configured: statusPayload.webhook_configured,
      device: statusPayload.device,
      phone_source: statusPayload.phone_source,
      can_send_messages: statusPayload.connected,
      can_use_automation: statusPayload.connected,
      integration: mergedIntegration,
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
