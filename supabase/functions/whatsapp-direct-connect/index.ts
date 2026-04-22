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
    admin.from("restaurants").select("id, name, owner_id").eq("id", restaurantId).maybeSingle(),
    admin.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);

  if (!restaurant) return { allowed: false, restaurant: null };
  return {
    allowed: restaurant.owner_id === userId || !!isSuperAdmin,
    restaurant,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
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

    const admin = createClient(supabaseUrl, serviceKey);
    const access = await canManageRestaurant(admin, user.id, restaurantId);
    if (!access.allowed || !access.restaurant) {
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

    if (!integration?.provider_instance_id || !integration?.provider_client_token || !integration?.provider_token) {
      return new Response(JSON.stringify({
        error: "not_configured",
        message: "A integração ainda não foi preparada pela equipe.",
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const zapiHeaders = { "Client-Token": integration.provider_client_token };
    const zapiBaseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;

    const [statusResponse, deviceResponse] = await Promise.all([
      fetch(`${zapiBaseUrl}/status`, { headers: zapiHeaders }),
      fetch(`${zapiBaseUrl}/device`, { headers: zapiHeaders }),
    ]);
    const statusJson = await statusResponse.json().catch(() => ({}));
    const deviceJson = await deviceResponse.json().catch(() => ({}));
    const statusMessage = typeof statusJson?.message === "string"
      ? statusJson.message
      : typeof statusJson?.error === "string"
        ? statusJson.error
        : null;
    const statusConnected = statusResponse.ok ? !!statusJson?.connected : false;
    const statusSmartphoneConnected = statusResponse.ok ? !!statusJson?.smartphoneConnected : false;

    if (!statusResponse.ok) {
      const failureMessage = statusMessage || "Não foi possível consultar o status da instância.";

      await admin
        .from("whatsapp_integrations")
        .update({
          connection_status: "error",
          status: "error",
          last_error: failureMessage,
          last_synced_at: new Date().toISOString(),
          last_status_at: new Date().toISOString(),
        })
        .eq("restaurant_id", restaurantId);

      return new Response(JSON.stringify({ error: "status_error", message: failureMessage }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let resolvedQrCodeBase64 = integration.qr_code_base64 || null;
    let resolvedQrCodeUrl = integration.qr_code_url || null;
    let resolvedConnectionStatus = integration.connection_status || "disconnected";
    let qrExpiresAt = integration.qr_expires_at || null;

    let resolvedLastError: string | null = null;
    let responseMessage: string | null = null;

    if (!statusConnected) {
      const qrResponse = await fetch(`${zapiBaseUrl}/qr-code/image`, { headers: zapiHeaders });
      if (qrResponse.ok) {
        const rawQr = (await qrResponse.text()).trim().replace(/^"|"$/g, "");
        resolvedQrCodeBase64 = rawQr.startsWith("data:image") ? rawQr : `data:image/png;base64,${rawQr}`;
        resolvedQrCodeUrl = null;
        qrExpiresAt = new Date(Date.now() + 60 * 1000).toISOString();
      } else {
        const qrJson = await qrResponse.json().catch(() => ({}));
        resolvedLastError = qrJson?.error || qrJson?.message || "Não foi possível gerar o QR Code da instância.";

        await admin
          .from("whatsapp_integrations")
          .update({
            connection_status: "error",
            status: "error",
            last_error: resolvedLastError,
            last_synced_at: new Date().toISOString(),
            last_status_at: new Date().toISOString(),
          })
          .eq("restaurant_id", restaurantId);

        return new Response(JSON.stringify({ error: "qr_error", message: resolvedLastError }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      resolvedConnectionStatus = statusSmartphoneConnected ? "awaiting_sync" : "pending_qr";
    } else {
      resolvedQrCodeBase64 = null;
      resolvedQrCodeUrl = null;
      qrExpiresAt = null;
      resolvedConnectionStatus = "connected";
      responseMessage = /already connected/i.test(statusMessage || "")
        ? statusMessage
        : "Instância já está conectada.";
    }

    const { error: upsertErr } = await admin
      .from("whatsapp_integrations")
      .update({
        business_name: access.restaurant.name,
        qr_code_url: resolvedQrCodeUrl,
        qr_code_base64: resolvedQrCodeBase64,
        qr_expires_at: qrExpiresAt,
        connection_status: resolvedConnectionStatus,
        status: resolvedConnectionStatus === "connected" ? "connected" : "pending",
        last_error: resolvedLastError,
        connected_phone: statusConnected ? (deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration.connected_phone) : integration.connected_phone,
        display_phone_number: statusConnected ? (deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration.display_phone_number) : integration.display_phone_number,
        connected_at: resolvedConnectionStatus === "connected" ? new Date().toISOString() : integration.connected_at,
        last_synced_at: new Date().toISOString(),
        last_status_at: new Date().toISOString(),
      })
      .eq("restaurant_id", restaurantId);

    if (upsertErr) {
      return new Response(JSON.stringify({ error: "db_error", details: upsertErr.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      success: true,
      provider: "zapi",
      instance_id: integration.provider_instance_id,
      message: responseMessage,
      connection_status: resolvedConnectionStatus,
      connected_phone: statusConnected ? (deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration.connected_phone) : integration.connected_phone,
      connected: statusConnected,
      smartphone_connected: statusSmartphoneConnected,
      phone_source: statusConnected ? "zapi_device" : "integration_record",
      device: deviceJson,
      qr_code_base64: resolvedQrCodeBase64,
      qr_expires_at: qrExpiresAt,
    }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "internal", message: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
