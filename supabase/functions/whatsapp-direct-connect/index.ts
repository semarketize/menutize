import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n\s_-]+$/;

type RestaurantAccess = {
  allowed: boolean;
  restaurant: { id: string; name: string; owner_id: string } | null;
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

  const {
    data: { user },
  } = await userClient.auth.getUser();

  return user ?? null;
}

async function canManageRestaurant(
  admin: ReturnType<typeof createClient>,
  userId: string,
  restaurantId: string,
): Promise<RestaurantAccess> {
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

function unwrapQrCandidate(input: unknown, depth = 0): string | null {
  if (depth > 8 || input == null) return null;

  if (typeof input === "string") {
    const trimmed = input.trim().replace(/^"+|"+$/g, "");
    if (!trimmed) return null;

    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        return unwrapQrCandidate(JSON.parse(trimmed), depth + 1);
      } catch {
        return trimmed;
      }
    }

    return trimmed;
  }

  if (Array.isArray(input)) {
    for (const item of input) {
      const extracted = unwrapQrCandidate(item, depth + 1);
      if (extracted) return extracted;
    }
    return null;
  }

  if (typeof input === "object") {
    const record = input as Record<string, unknown>;
    const priorityKeys = ["qr_code_data_url", "qr_code_base64", "value", "data", "image", "qr", "base64"];

    for (const key of priorityKeys) {
      const extracted = unwrapQrCandidate(record[key], depth + 1);
      if (extracted) return extracted;
    }

    for (const value of Object.values(record)) {
      const extracted = unwrapQrCandidate(value, depth + 1);
      if (extracted) return extracted;
    }
  }

  return null;
}

function normalizeQrPayload(input: unknown) {
  const extracted = unwrapQrCandidate(input);
  if (!extracted) return null;

  let cleaned = extracted;
  const dataUriMatch = cleaned.match(/^data:image\/[a-zA-Z0-9.+-]+;base64,(.*)$/i);
  if (dataUriMatch?.[1]) {
    cleaned = dataUriMatch[1];
  }

  cleaned = cleaned.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  if (cleaned.length < 100 || !BASE64_PATTERN.test(cleaned)) return null;

  return {
    qr_code_base64_raw: cleaned,
    qr_code_data_url: `data:image/png;base64,${cleaned}`,
  };
}

async function updateIntegrationError(
  admin: ReturnType<typeof createClient>,
  restaurantId: string,
  message: string,
) {
  await admin
    .from("whatsapp_integrations")
    .update({
      connection_status: "error",
      status: "error",
      last_error: message,
      last_synced_at: nowIso(),
      last_status_at: nowIso(),
    })
    .eq("restaurant_id", restaurantId);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const user = await getAuthUser(req);

    if (!user) {
      return jsonResponse({ error: "unauthorized" }, 401);
    }

    const body = await req.json().catch(() => ({}));
    const restaurantId = typeof body.restaurant_id === "string" ? body.restaurant_id : undefined;
    if (!restaurantId) {
      return jsonResponse({ error: "restaurant_id required" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const access = await canManageRestaurant(admin, user.id, restaurantId);
    if (!access.allowed || !access.restaurant) {
      return jsonResponse({ error: "forbidden" }, 403);
    }

    const { data: integration } = await admin
      .from("whatsapp_integrations")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!integration?.provider_instance_id || !integration?.provider_client_token || !integration?.provider_token) {
      return jsonResponse(
        {
          error: "not_configured",
          message: "A integração ainda não foi preparada pela equipe.",
        },
        400,
      );
    }

    const zapiHeaders = { "Client-Token": integration.provider_client_token };
    const zapiBaseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;

    const [statusResponse, deviceResponse] = await Promise.all([
      fetch(`${zapiBaseUrl}/status`, { headers: zapiHeaders }),
      fetch(`${zapiBaseUrl}/device`, { headers: zapiHeaders }),
    ]);

    const statusJson = await statusResponse.json().catch(() => ({}));
    const deviceJson = await deviceResponse.json().catch(() => ({}));
    const statusMessage =
      typeof statusJson?.message === "string"
        ? statusJson.message
        : typeof statusJson?.error === "string"
          ? statusJson.error
          : null;

    const statusConnected = statusResponse.ok ? !!statusJson?.connected : false;
    const statusSmartphoneConnected = statusResponse.ok ? !!statusJson?.smartphoneConnected : false;

    if (!statusResponse.ok) {
      const failureMessage = statusMessage || "Não foi possível consultar o status da instância.";
      console.error("[whatsapp-direct-connect] status_error", {
        restaurantId,
        provider_instance_id: integration.provider_instance_id,
        message: failureMessage,
      });
      await updateIntegrationError(admin, restaurantId, failureMessage);
      return jsonResponse({ error: "status_error", message: failureMessage }, 400);
    }

    let resolvedQrBase64 = integration.qr_code_base64 || null;
    let resolvedQrDataUrl = resolvedQrBase64 ? `data:image/png;base64,${resolvedQrBase64}` : null;
    let qrExpiresAt = integration.qr_expires_at || null;
    let resolvedConnectionStatus = integration.connection_status || "disconnected";
    let resolvedLastError: string | null = null;
    let responseMessage: string | null = null;

    if (!statusConnected) {
      const qrResponse = await fetch(`${zapiBaseUrl}/qr-code/image`, { headers: zapiHeaders });

      if (!qrResponse.ok) {
        const qrJson = await qrResponse.json().catch(() => ({}));
        resolvedLastError = qrJson?.error || qrJson?.message || "Não foi possível gerar o QR Code da instância.";
        console.error("[whatsapp-direct-connect] qr_generation_failed", {
          restaurantId,
          provider_instance_id: integration.provider_instance_id,
          message: resolvedLastError,
        });
        await updateIntegrationError(admin, restaurantId, resolvedLastError);
        return jsonResponse({ error: "qr_generation_failed", message: resolvedLastError }, 400);
      }

      const rawQrPayload = await qrResponse.text();
      const normalizedQr = normalizeQrPayload(rawQrPayload);
      console.info("[whatsapp-direct-connect] qr_payload_received", {
        restaurantId,
        provider_instance_id: integration.provider_instance_id,
        parsed: !!normalizedQr,
        raw_preview: rawQrPayload.slice(0, 120),
        qr_length: normalizedQr?.qr_code_base64_raw.length ?? 0,
      });

      if (!normalizedQr) {
        resolvedLastError = "O provedor retornou um QR inválido para esta instância.";
        await updateIntegrationError(admin, restaurantId, resolvedLastError);
        return jsonResponse({ error: "qr_invalid_payload", message: resolvedLastError }, 400);
      }

      resolvedQrBase64 = normalizedQr.qr_code_base64_raw;
      resolvedQrDataUrl = normalizedQr.qr_code_data_url;
      qrExpiresAt = new Date(Date.now() + 60 * 1000).toISOString();
      resolvedConnectionStatus = statusSmartphoneConnected ? "awaiting_sync" : "pending_qr";
    } else {
      resolvedQrBase64 = null;
      resolvedQrDataUrl = null;
      qrExpiresAt = null;
      resolvedConnectionStatus = "connected";
      responseMessage = /already connected/i.test(statusMessage || "") ? statusMessage : "Instância já está conectada.";
    }

    const connectedPhone = statusConnected
      ? deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration.connected_phone
      : integration.connected_phone;

    const displayPhoneNumber = statusConnected
      ? deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || integration.display_phone_number
      : integration.display_phone_number;

    const { error: updateError } = await admin
      .from("whatsapp_integrations")
      .update({
        business_name: access.restaurant.name,
        qr_code_url: null,
        qr_code_base64: resolvedQrBase64,
        qr_expires_at: qrExpiresAt,
        connection_status: resolvedConnectionStatus,
        status: resolvedConnectionStatus === "connected" ? "connected" : "pending",
        last_error: resolvedLastError,
        connected_phone: connectedPhone,
        display_phone_number: displayPhoneNumber,
        connected_at: resolvedConnectionStatus === "connected" ? nowIso() : integration.connected_at,
        last_synced_at: nowIso(),
        last_status_at: nowIso(),
      })
      .eq("restaurant_id", restaurantId);

    if (updateError) {
      return jsonResponse({ error: "db_error", details: updateError.message }, 500);
    }

    return jsonResponse({
      success: true,
      provider: "zapi",
      instance_id: integration.provider_instance_id,
      message: responseMessage,
      connection_status: resolvedConnectionStatus,
      connected_phone: connectedPhone,
      display_phone_number: displayPhoneNumber,
      connected: statusConnected,
      smartphone_connected: statusSmartphoneConnected,
      phone_source: statusConnected ? "zapi_device" : "integration_record",
      device: deviceJson,
      qr_code_base64: resolvedQrBase64,
      qr_code_base64_raw: resolvedQrBase64,
      qr_code_data_url: resolvedQrDataUrl,
      qr_expires_at: qrExpiresAt,
      last_error: resolvedLastError,
    });
  } catch (e) {
    console.error("[whatsapp-direct-connect] internal", e);
    return jsonResponse({ error: "internal", message: String(e) }, 500);
  }
});
