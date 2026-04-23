import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BASE64_PATTERN = /^[A-Za-z0-9+/=\r\n\s_-]+$/;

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

async function canManageRestaurant(admin: ReturnType<typeof createClient>, userId: string, restaurantId: string) {
  const [{ data: restaurant }, { data: isSuperAdmin }] = await Promise.all([
    admin.from("restaurants").select("id, owner_id").eq("id", restaurantId).maybeSingle(),
    admin.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);

  return !!restaurant && (restaurant.owner_id === userId || !!isSuperAdmin);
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

async function fetchZApiStatus(integration: any) {
  if (!integration?.provider_instance_id || !integration?.provider_token || !integration?.provider_client_token) {
    return {
      provider: "zapi",
      connected: false,
      connection_status: "not_configured",
      smartphone_connected: false,
      qr_code_base64: null,
      qr_code_base64_raw: null,
      qr_code_data_url: null,
      qr_code_url: null,
      last_error: null,
      info_message: "A instância Z-API ainda não foi provisionada para este restaurante.",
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
  const statusMessage =
    typeof statusJson?.message === "string"
      ? statusJson.message
      : typeof statusJson?.error === "string"
        ? statusJson.error
        : null;

  if (!statusResponse.ok) {
    const message = statusMessage || "Não foi possível consultar o status da instância.";
    return {
      provider: "zapi",
      connected: false,
      connection_status: "error",
      smartphone_connected: false,
      qr_code_base64: integration?.qr_code_base64 || null,
      qr_code_base64_raw: integration?.qr_code_base64 || null,
      qr_code_data_url: integration?.qr_code_base64 ? `data:image/png;base64,${integration.qr_code_base64}` : null,
      qr_code_url: integration?.qr_code_url || null,
      last_error: message,
      info_message: null,
      updated_fields: {
        connection_status: "error",
        status: "error",
        last_error: message,
        last_status_at: nowIso(),
        last_synced_at: nowIso(),
      },
    };
  }

  const connected = !!statusJson?.connected;
  const smartphoneConnected = !!statusJson?.smartphoneConnected;
  const connectionStatus = connected ? "connected" : smartphoneConnected ? "awaiting_sync" : "pending_qr";

  let qrCodeBase64 = integration?.qr_code_base64 || null;
  let qrCodeDataUrl = qrCodeBase64 ? `data:image/png;base64,${qrCodeBase64}` : null;
  let qrCodeUrl = integration?.qr_code_url || null;
  let qrExpiresAt = integration?.qr_expires_at || null;
  let resolvedLastError: string | null = null;
  const infoMessage = connected && /already connected/i.test(statusMessage || "") ? statusMessage : null;

  if (!connected) {
    const qrResponse = await fetch(`${baseUrl}/qr-code/image`, { headers });
    if (!qrResponse.ok) {
      const qrJson = await qrResponse.json().catch(() => ({}));
      resolvedLastError = qrJson?.error || qrJson?.message || "Não foi possível gerar o QR Code da instância.";
      return {
        provider: "zapi",
        connected: false,
        connection_status: "error",
        smartphone_connected: false,
        qr_code_base64: integration?.qr_code_base64 || null,
        qr_code_base64_raw: integration?.qr_code_base64 || null,
        qr_code_data_url: integration?.qr_code_base64 ? `data:image/png;base64,${integration.qr_code_base64}` : null,
        qr_code_url: integration?.qr_code_url || null,
        last_error: resolvedLastError,
        info_message: null,
        updated_fields: {
          connection_status: "error",
          status: "error",
          last_error: resolvedLastError,
          last_status_at: nowIso(),
          last_synced_at: nowIso(),
        },
      };
    }

    const rawQrPayload = await qrResponse.text();
    const normalizedQr = normalizeQrPayload(rawQrPayload);

    if (!normalizedQr) {
      resolvedLastError = "O provedor retornou um QR inválido para esta instância.";
      return {
        provider: "zapi",
        connected: false,
        connection_status: "error",
        smartphone_connected: false,
        qr_code_base64: integration?.qr_code_base64 || null,
        qr_code_base64_raw: integration?.qr_code_base64 || null,
        qr_code_data_url: integration?.qr_code_base64 ? `data:image/png;base64,${integration.qr_code_base64}` : null,
        qr_code_url: integration?.qr_code_url || null,
        last_error: resolvedLastError,
        info_message: null,
        updated_fields: {
          connection_status: "error",
          status: "error",
          last_error: resolvedLastError,
          last_status_at: nowIso(),
          last_synced_at: nowIso(),
        },
      };
    }

    qrCodeBase64 = normalizedQr.qr_code_base64_raw;
    qrCodeDataUrl = normalizedQr.qr_code_data_url;
    qrCodeUrl = null;
    qrExpiresAt = new Date(Date.now() + 60 * 1000).toISOString();
  } else {
    qrCodeBase64 = null;
    qrCodeDataUrl = null;
    qrCodeUrl = null;
    qrExpiresAt = null;
  }

  const resolvedConnectedPhone = connected
    ? deviceJson?.phone || deviceJson?.phoneNumber || deviceJson?.number || null
    : null;

  const updatedFields = {
    provider: "zapi",
    connection_status: connectionStatus,
    status: connected ? "connected" : "pending",
    qr_code_base64: qrCodeBase64,
    qr_code_url: qrCodeUrl,
    qr_expires_at: qrExpiresAt,
    last_error: resolvedLastError,
    last_status_at: nowIso(),
    connected_at: connected ? nowIso() : integration?.connected_at,
    connected_phone: resolvedConnectedPhone,
    display_phone_number: resolvedConnectedPhone,
    last_synced_at: nowIso(),
  };

  return {
    provider: "zapi",
    connected,
    connection_status: connectionStatus,
    smartphone_connected: smartphoneConnected,
    qr_code_base64: qrCodeBase64,
    qr_code_base64_raw: qrCodeBase64,
    qr_code_data_url: qrCodeDataUrl,
    qr_code_url: qrCodeUrl,
    last_error: resolvedLastError,
    info_message: infoMessage,
    webhook_configured: !!integration?.webhook_url,
    device: deviceJson,
    phone_source: connected ? "zapi_device" : null,
    connected_phone: resolvedConnectedPhone,
    display_phone_number: resolvedConnectedPhone,
    updated_fields: updatedFields,
  };
}

function buildMetaStatus(integration: any) {
  const connectionStatus = integration?.connection_status || integration?.status || "not_configured";
  const connected = connectionStatus === "connected";
  const infoMessage = connected
    ? "Canal oficial conectado pela Meta. Esse fluxo não depende de QR da Z-API."
    : connectionStatus === "pending_number_selection"
      ? "A conta foi autenticada, mas a Meta ainda precisa concluir a seleção ou verificação do número."
      : "O fluxo oficial da Meta está disponível para este restaurante.";

  return {
    provider: "meta_cloud",
    connected,
    connection_status: connectionStatus,
    smartphone_connected: false,
    qr_code_base64: null,
    qr_code_base64_raw: null,
    qr_code_data_url: null,
    qr_code_url: null,
    last_error: integration?.last_error || null,
    info_message: infoMessage,
    webhook_configured: !!integration?.webhook_url,
    device: null,
    phone_source: connected ? "meta_cloud" : null,
    connected_phone: integration?.connected_phone || integration?.display_phone_number || null,
    display_phone_number: integration?.display_phone_number || integration?.connected_phone || null,
    updated_fields: {
      provider: "meta_cloud",
      last_status_at: nowIso(),
      last_synced_at: connected ? nowIso() : integration?.last_synced_at,
    },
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

    const body = await req.json().catch(() => ({}));
    const restaurantId = typeof body.restaurant_id === "string" ? body.restaurant_id : undefined;
    if (!restaurantId) {
      return jsonResponse({ error: "restaurant_id required" }, 400);
    }

    const allowed = await canManageRestaurant(admin, user.id, restaurantId);
    if (!allowed) {
      return jsonResponse({ error: "forbidden" }, 403);
    }

    const { data: integration } = await admin
      .from("whatsapp_integrations")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!integration) {
      return jsonResponse({
        provider: "zapi",
        connected: false,
        connection_status: "not_configured",
        smartphone_connected: false,
        qr_code_base64: null,
        qr_code_base64_raw: null,
        qr_code_data_url: null,
        can_send_messages: false,
        can_use_automation: false,
        info_message: "Nenhum canal foi preparado ainda para este restaurante.",
        integration: null,
      });
    }

    const provider = integration.provider === "meta_cloud"
      ? "meta_cloud"
      : integration.provider === "zapi"
        ? "zapi"
        : integration.provider_instance_id
          ? "zapi"
          : integration.phone_number_id
            ? "meta_cloud"
            : "zapi";

    const statusPayload = provider === "meta_cloud"
      ? buildMetaStatus(integration)
      : await fetchZApiStatus({ ...integration, provider: "zapi" });

    if (statusPayload.updated_fields) {
      await admin
        .from("whatsapp_integrations")
        .update(statusPayload.updated_fields)
        .eq("restaurant_id", restaurantId);
    }

    const mergedIntegration = {
      ...integration,
      ...(statusPayload.updated_fields || {}),
      provider,
    };

    return jsonResponse({
      provider,
      connected: statusPayload.connected,
      connection_status: statusPayload.connection_status,
      smartphone_connected: statusPayload.smartphone_connected,
      qr_code_base64: statusPayload.qr_code_base64,
      qr_code_base64_raw: statusPayload.qr_code_base64_raw,
      qr_code_data_url: statusPayload.qr_code_data_url,
      qr_code_url: statusPayload.qr_code_url,
      last_error: statusPayload.last_error,
      info_message: statusPayload.info_message ?? null,
      webhook_configured: statusPayload.webhook_configured,
      device: statusPayload.device,
      phone_source: statusPayload.phone_source,
      connected_phone: statusPayload.connected_phone,
      display_phone_number: statusPayload.display_phone_number,
      can_send_messages: statusPayload.connected,
      can_use_automation: statusPayload.connected,
      integration: mergedIntegration,
    });
  } catch (error) {
    console.error("[whatsapp-connection-status] internal", error);
    return jsonResponse({ error: error instanceof Error ? error.message : "internal" }, 500);
  }
});
