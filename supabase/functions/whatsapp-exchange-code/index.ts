// Recebe o `code` retornado pelo Embedded Signup da Meta e o `waba_id` + `phone_number_id`
// selecionados pelo restaurante. Troca o code por um access token de longa duração e
// salva no whatsapp_integrations (1 por restaurante).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface Body {
  restaurant_id: string;
  code: string;
  waba_id: string;
  phone_number_id: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const APP_ID = Deno.env.get("META_APP_ID");
    const APP_SECRET = Deno.env.get("META_APP_SECRET");
    const GRAPH_VERSION = Deno.env.get("META_GRAPH_API_VERSION") || "v25.0";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!APP_ID || !APP_SECRET) {
      return new Response(JSON.stringify({ error: "Meta app credentials missing" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Valida JWT do usuário
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json()) as Body;
    if (!body.restaurant_id || !body.code || !body.waba_id || !body.phone_number_id) {
      return new Response(JSON.stringify({ error: "missing fields" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    // Confere se o usuário é dono do restaurante
    const { data: rest } = await admin
      .from("restaurants")
      .select("id,name,owner_id")
      .eq("id", body.restaurant_id)
      .maybeSingle();
    if (!rest || rest.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1) Troca code por access token
    const tokenUrl = `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token` +
      `?client_id=${APP_ID}&client_secret=${APP_SECRET}&code=${encodeURIComponent(body.code)}`;
    const tokenRes = await fetch(tokenUrl);
    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      console.error("Token exchange failed", tokenJson);
      return new Response(JSON.stringify({ error: "token_exchange_failed", details: tokenJson }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const accessToken: string = tokenJson.access_token;

    // 2) Pega metadados do número (display_phone_number)
    const phoneRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${body.phone_number_id}?fields=display_phone_number,verified_name`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    const phoneJson = await phoneRes.json();

    // 3) Registra/atualiza no banco (upsert por restaurant_id)
    const { error: upsertErr } = await admin
      .from("whatsapp_integrations")
      .upsert({
        restaurant_id: body.restaurant_id,
        waba_id: body.waba_id,
        phone_number_id: body.phone_number_id,
        access_token: accessToken,
        display_phone_number: phoneJson?.display_phone_number ?? null,
        business_name: phoneJson?.verified_name ?? rest.name,
        status: "connected",
        last_error: null,
        connected_at: new Date().toISOString(),
        last_synced_at: new Date().toISOString(),
      }, { onConflict: "restaurant_id" });

    if (upsertErr) {
      console.error("Upsert error", upsertErr);
      return new Response(JSON.stringify({ error: "db_error", details: upsertErr.message }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4) Inscreve o app no WABA para receber webhooks
    await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${body.waba_id}/subscribed_apps`,
      { method: "POST", headers: { Authorization: `Bearer ${accessToken}` } },
    ).catch((e) => console.warn("subscribed_apps warning", e));

    return new Response(JSON.stringify({
      success: true,
      display_phone_number: phoneJson?.display_phone_number,
      business_name: phoneJson?.verified_name,
    }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "internal", message: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
