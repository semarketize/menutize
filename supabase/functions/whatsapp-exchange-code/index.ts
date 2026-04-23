import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { z } from "https://esm.sh/zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BodySchema = z.object({
  restaurant_id: z.string().uuid(),
  code: z.string().min(1),
  waba_id: z.string().min(1),
  phone_number_id: z.string().min(1),
});

type Body = z.infer<typeof BodySchema>;

type RestaurantRecord = {
  id: string;
  name: string;
  owner_id: string;
};

type PhoneMetadata = {
  id?: string;
  display_phone_number?: string | null;
  verified_name?: string | null;
  code_verification_status?: string | null;
  name_status?: string | null;
  quality_rating?: string | null;
  status?: string | null;
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function upsertIntegrationState(
  admin: ReturnType<typeof createClient>,
  body: Body,
  rest: RestaurantRecord,
  accessToken: string,
  status: string,
  lastError: string | null,
  metadata?: PhoneMetadata,
) {
  const payload = {
    restaurant_id: body.restaurant_id,
    provider: "meta_cloud",
    waba_id: body.waba_id,
    phone_number_id: body.phone_number_id,
    access_token: accessToken,
    display_phone_number: metadata?.display_phone_number ?? null,
    connected_phone: metadata?.display_phone_number ?? null,
    business_name: metadata?.verified_name ?? rest.name,
    status,
    connection_status: status,
    last_error: lastError,
    connected_at: new Date().toISOString(),
    last_status_at: new Date().toISOString(),
    last_synced_at: status === "connected" ? new Date().toISOString() : null,
    qr_code_base64: null,
    qr_code_url: null,
    qr_expires_at: null,
    provider_instance_id: null,
    provider_client_token: null,
    provider_token: null,
  };

  const { error } = await admin
    .from("whatsapp_integrations")
    .upsert(payload, { onConflict: "restaurant_id" });

  return error;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const APP_ID = Deno.env.get("META_APP_ID");
    const APP_SECRET = Deno.env.get("META_APP_SECRET");
    const GRAPH_VERSION = Deno.env.get("META_GRAPH_API_VERSION") || "v25.0";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

    if (!APP_ID || !APP_SECRET) {
      return jsonResponse(500, { error: "meta_credentials_missing", message: "As credenciais da Meta não estão configuradas no backend." });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return jsonResponse(401, { error: "unauthorized", message: "Sessão inválida para conectar o WhatsApp." });

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
    } = await userClient.auth.getUser();

    if (!user) return jsonResponse(401, { error: "unauthorized", message: "Faça login novamente antes de conectar o WhatsApp." });

    const parsedBody = BodySchema.safeParse(await req.json());
    if (!parsedBody.success) {
      return jsonResponse(400, {
        error: "invalid_body",
        message: "Dados obrigatórios da conexão não foram enviados corretamente.",
        details: parsedBody.error.flatten().fieldErrors,
      });
    }

    const body = parsedBody.data;
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: rest } = await admin
      .from("restaurants")
      .select("id,name,owner_id")
      .eq("id", body.restaurant_id)
      .maybeSingle<RestaurantRecord>();

    if (!rest || rest.owner_id !== user.id) {
      return jsonResponse(403, { error: "forbidden", message: "Somente o dono do restaurante pode conectar este número." });
    }

    const tokenUrl = `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token` +
      `?client_id=${APP_ID}&client_secret=${APP_SECRET}&code=${encodeURIComponent(body.code)}`;
    const tokenRes = await fetch(tokenUrl);
    const tokenJson = await tokenRes.json();

    if (!tokenRes.ok || !tokenJson.access_token) {
      return jsonResponse(400, {
        error: "token_exchange_failed",
        message: "A Meta autorizou o login, mas o código de conexão não pôde ser trocado pelo token final.",
        details: tokenJson,
      });
    }

    const accessToken: string = tokenJson.access_token;

    const phoneRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${body.phone_number_id}?fields=id,display_phone_number,verified_name,code_verification_status,name_status,quality_rating,status`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const phoneJson = await phoneRes.json();

    const wabaPhonesRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${body.waba_id}/phone_numbers?fields=id,display_phone_number,verified_name,code_verification_status,name_status,quality_rating,status`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const wabaPhonesJson = await wabaPhonesRes.json();

    const matchedPhone = Array.isArray(wabaPhonesJson?.data)
      ? wabaPhonesJson.data.find((item: PhoneMetadata) => item.id === body.phone_number_id)
      : null;

    const resolvedPhone: PhoneMetadata | null = matchedPhone || (phoneRes.ok ? phoneJson : null);
    const phoneReady = Boolean(resolvedPhone?.display_phone_number);
    const isCoexistenceFlow = tokenJson?.granular_scopes?.some?.((scope: { scope?: string }) => scope?.scope === "whatsapp_business_messaging") || false;

    if (!wabaPhonesRes.ok || !phoneReady) {
      const message = !phoneReady
        ? isCoexistenceFlow
          ? "A conta foi autenticada, mas a Meta ainda não finalizou o vínculo do número em coexistência. Volte para o assistente oficial e conclua a seleção, a verificação e a confirmação final do número que já está no WhatsApp Business."
          : "A conta foi autenticada, mas a Meta ainda não finalizou a seleção ou a verificação do número. Volte para o assistente oficial e conclua a etapa do número até a confirmação final."
        : "Não foi possível confirmar o número selecionado dentro da conta do WhatsApp Business.";

      const upsertError = await upsertIntegrationState(
        admin,
        body,
        rest,
        accessToken,
        "pending_number_selection",
        message,
        resolvedPhone || undefined,
      );

      if (upsertError) {
        return jsonResponse(500, { error: "db_error", message: upsertError.message });
      }

      return jsonResponse(409, {
        error: "phone_number_not_ready",
        message,
        details: {
          is_coexistence_flow: isCoexistenceFlow,
          phone_lookup: phoneJson,
          waba_phone_numbers: wabaPhonesJson,
        },
      });
    }

    const upsertErr = await upsertIntegrationState(
      admin,
      body,
      rest,
      accessToken,
      "connected",
      null,
      resolvedPhone || undefined,
    );

    if (upsertErr) {
      return jsonResponse(500, { error: "db_error", message: upsertErr.message });
    }

    await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${body.waba_id}/subscribed_apps`,
      { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } },
    ).catch((error) => console.warn("subscribed_apps warning", error));

    return jsonResponse(200, {
      success: true,
      provider: "meta_cloud",
      display_phone_number: resolvedPhone?.display_phone_number,
      business_name: resolvedPhone?.verified_name,
      phone_status: resolvedPhone?.status ?? null,
      code_verification_status: resolvedPhone?.code_verification_status ?? null,
    });
  } catch (error) {
    console.error(error);
    return jsonResponse(500, { error: "internal", message: String(error) });
  }
});
