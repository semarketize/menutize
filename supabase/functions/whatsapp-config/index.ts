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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const META_APP_ID = Deno.env.get("META_APP_ID");
    const META_CONFIG_ID = Deno.env.get("META_WHATSAPP_CONFIG_ID");
    const META_GRAPH_API_VERSION = Deno.env.get("META_GRAPH_API_VERSION") || "v25.0";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "unauthorized" }, 401);
    }

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
    } = await userClient.auth.getUser();
    if (!user) {
      return jsonResponse({ error: "unauthorized" }, 401);
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const body = await req.json().catch(() => ({}));
    const restaurantId = typeof body.restaurant_id === "string" ? body.restaurant_id : null;

    const restaurantQuery = admin
      .from("restaurants")
      .select("id, owner_id")
      .eq(restaurantId ? "id" : "owner_id", restaurantId || user.id)
      .maybeSingle();

    const { data: restaurant } = await restaurantQuery;

    const webhookUrl = `https://${Deno.env.get("SUPABASE_URL")?.replace("https://", "").replace(".supabase.co", "")}.supabase.co/functions/v1/whatsapp-webhook`;

    return jsonResponse({
      provider: "zapi",
      webhook_url: webhookUrl,
      setup_steps: [
        "Confirme Instance ID, Token e Client-Token da instância Z-API.",
        "Cadastre a webhook_url no painel do provedor usado para QR.",
        "Depois disso o restaurante já consegue gerar o QR normalmente.",
        "Faça um teste real de conexão e uma mensagem de validação.",
      ],
      webhook_status_hint: "No modelo por QR da Z-API, cada número precisa de uma instância própria antes do QR aparecer.",
      restaurant_id: restaurant?.id ?? null,
      meta: {
        enabled: Boolean(META_APP_ID && META_CONFIG_ID),
        app_id: META_APP_ID ?? null,
        config_id: META_CONFIG_ID ?? null,
        graph_version: META_GRAPH_API_VERSION,
      },
      app_id: META_APP_ID ?? null,
      config_id: META_CONFIG_ID ?? null,
      graph_version: META_GRAPH_API_VERSION,
    });
  } catch (error) {
    return jsonResponse({ error: error instanceof Error ? error.message : "internal" }, 500);
  }
});
