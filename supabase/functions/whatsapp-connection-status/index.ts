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

  try {
    const { data, error } = await userClient.auth.getUser();
    if (error) {
      console.warn("[whatsapp-connection-status] auth.getUser error:", error.message);
      return null;
    }
    return data?.user ?? null;
  } catch (err) {
    console.warn("[whatsapp-connection-status] auth.getUser threw:", err);
    return null;
  }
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
      connected_phone: null,
      display_phone_number: null,
      last_error: null,
      info_message: "A instância Z-API ainda não foi provisionada para este restaurante.",
      webhook_configured: !!integration?.webhook_url,
      device: null,
      phone_source: null,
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
  const statusCheckedAt = nowIso();
  const syncCheckedAt = nowIso();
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
      session_state: "error",
      smartphone_connected: false,
      qr_code_base64: integration?.qr_code_base64 || null,
      qr_code_base64_raw: integration?.qr_code_base64 || null,
      qr_code_data_url: integration?.qr_code_base64 ? `data:image/png;base64,${integration.qr_code_base64}` : null,
      qr_code_url: integration?.qr_code_url || null,
      connected_phone: null,
      display_phone_number: null,
      last_error: message,
      info_message: null,
      webhook_configured: !!integration?.webhook_url,
      device: null,
      phone_source: null,
      updated_fields: {
        provider: "zapi",
        connection_status: "error",
        status: "error",
        last_error: message,
        last_status_at: statusCheckedAt,
        last_synced_at: syncCheckedAt,
      },
    };
  }

  const connected = !!statusJson?.connected;
  const smartphoneConnected = !!statusJson?.smartphoneConnected;
  const wasPreviouslyConnected = (integration?.connection_status || integration?.status) === "connected";

  let qrCodeBase64 = integration?.qr_code_base64 || null;
  let qrCodeDataUrl = qrCodeBase64 ? `data:image/png;base64,${qrCodeBase64}` : null;
  let qrCodeUrl = integration?.qr_code_url || null;
  let qrExpiresAt = integration?.qr_expires_at || null;
  let resolvedLastError: string | null = null;
  let infoMessage = connected && /already connected/i.test(statusMessage || "") ? statusMessage : null;
  let sessionState: "connected" | "disconnected_but_provisioned" | "qr_pending" | "awaiting_sync" | "not_configured" | "error" = connected
    ? "connected"
    : smartphoneConnected
      ? "awaiting_sync"
      : "disconnected_but_provisioned";
  let connectionStatus: "connected" | "ready_for_qr" | "pending_qr" | "awaiting_sync" | "error" = connected
    ? "connected"
    : smartphoneConnected
      ? "awaiting_sync"
      : "ready_for_qr";

  if (!connected) {
    qrCodeBase64 = null;
    qrCodeDataUrl = null;
    qrCodeUrl = null;
    qrExpiresAt = null;

    if (!smartphoneConnected) {
      const qrResponse = await fetch(`${baseUrl}/qr-code/image`, { headers }).catch(() => null);

      if (qrResponse?.ok) {
        const rawQrPayload = await qrResponse.text();
        const normalizedQr = normalizeQrPayload(rawQrPayload);

        if (normalizedQr) {
          qrCodeBase64 = normalizedQr.qr_code_base64_raw;
          qrCodeDataUrl = normalizedQr.qr_code_data_url;
          qrExpiresAt = new Date(Date.now() + 60 * 1000).toISOString();
          connectionStatus = "pending_qr";
          sessionState = "qr_pending";
          infoMessage = wasPreviouslyConnected
            ? "A sessão foi encerrada fora do painel. O novo QR já está disponível para reconectar a unidade."
            : "A instância está pronta e o QR já pode ser lido pelo restaurante.";
        } else {
          infoMessage = wasPreviouslyConnected
            ? "A sessão foi encerrada fora do painel. A instância continua provisionada e já pode gerar um novo QR."
            : "A instância está provisionada e pronta para gerar um novo QR.";
        }
      } else {
        infoMessage = wasPreviouslyConnected
          ? "A sessão foi encerrada fora do painel. A instância continua provisionada e já pode gerar um novo QR."
          : "A instância está provisionada e pronta para gerar um novo QR.";
      }
    } else {
      infoMessage = "O QR já foi lido e a Z-API está finalizando a sincronização da sessão.";
    }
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
    last_status_at: statusCheckedAt,
    connected_at: connected ? nowIso() : null,
    connected_phone: resolvedConnectedPhone,
    display_phone_number: resolvedConnectedPhone,
    last_synced_at: syncCheckedAt,
  };

  return {
    provider: "zapi",
    connected,
    connection_status: connectionStatus,
    session_state: sessionState,
    smartphone_connected: smartphoneConnected,
    qr_code_base64: qrCodeBase64,
    qr_code_base64_raw: qrCodeBase64,
    qr_code_data_url: qrCodeDataUrl,
    qr_code_url: qrCodeUrl,
    connected_phone: resolvedConnectedPhone,
    display_phone_number: resolvedConnectedPhone,
    last_error: resolvedLastError,
    info_message: infoMessage,
    webhook_configured: !!integration?.webhook_url,
    device: deviceJson,
    phone_source: connected ? "zapi_device" : null,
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
        session_state: "not_configured",
        smartphone_connected: false,
        qr_code_base64: null,
        qr_code_base64_raw: null,
        qr_code_data_url: null,
        qr_code_url: null,
        connected_phone: null,
        display_phone_number: null,
        can_send_messages: false,
        can_use_automation: false,
        info_message: "Nenhum canal foi preparado ainda para este restaurante.",
        last_error: null,
        webhook_configured: false,
        device: null,
        phone_source: null,
        integration: null,
      });
    }

    const provider = "zapi";
    const statusPayload = await fetchZApiStatus({ ...integration, provider });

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
      session_state: statusPayload.session_state,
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
