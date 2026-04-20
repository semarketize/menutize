// Conecta o WhatsApp do restaurante usando token + IDs já obtidos manualmente
// no painel da Meta (modo "BYO token"). Evita o fluxo OAuth/Embedded Signup.
// Os 3 valores ficam em secrets:
//   WHATSAPP_TEMP_ACCESS_TOKEN, WHATSAPP_WABA_ID, WHATSAPP_PHONE_NUMBER_ID
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const GRAPH_VERSION = Deno.env.get("META_GRAPH_API_VERSION") || "v25.0";

    const ACCESS_TOKEN = Deno.env.get("WHATSAPP_TEMP_ACCESS_TOKEN");
    const WABA_ID = Deno.env.get("WHATSAPP_WABA_ID");
    const PHONE_NUMBER_ID = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");

    if (!ACCESS_TOKEN || !WABA_ID || !PHONE_NUMBER_ID) {
      return new Response(JSON.stringify({
        error: "missing_secrets",
        message: "Defina WHATSAPP_TEMP_ACCESS_TOKEN, WHATSAPP_WABA_ID e WHATSAPP_PHONE_NUMBER_ID nos secrets.",
      }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Auth do usuário
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({} as any));
    const restaurant_id: string | undefined = body.restaurant_id;
    if (!restaurant_id) {
      return new Response(JSON.stringify({ error: "restaurant_id required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Garante ownership do restaurante
    const { data: rest } = await admin
      .from("restaurants")
      .select("id,name,owner_id")
      .eq("id", restaurant_id)
      .maybeSingle();
    if (!rest || rest.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: "forbidden" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 1) Valida o token chamando Graph API e busca metadata do número
    const phoneRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${PHONE_NUMBER_ID}?fields=display_phone_number,verified_name`,
      { headers: { Authorization: `Bearer ${ACCESS_TOKEN}` } },
    );
    const phoneJson = await phoneRes.json();
    if (!phoneRes.ok) {
      console.error("Phone metadata fetch failed", phoneJson);
      return new Response(JSON.stringify({
        error: "invalid_token_or_phone_id",
        details: phoneJson?.error?.message || phoneJson,
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // 2) Upsert da integração
    const { error: upsertErr } = await admin
      .from("whatsapp_integrations")
      .upsert({
        restaurant_id,
        waba_id: WABA_ID,
        phone_number_id: PHONE_NUMBER_ID,
        access_token: ACCESS_TOKEN,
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

    // 3) Inscreve o app no WABA (best-effort)
    const subRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${WABA_ID}/subscribed_apps`,
      { method: "POST", headers: { Authorization: `Bearer ${ACCESS_TOKEN}` } },
    ).catch((e) => {
      console.warn("subscribed_apps warning", e);
      return null;
    });
    const subJson = subRes ? await subRes.json().catch(() => null) : null;

    return new Response(JSON.stringify({
      success: true,
      display_phone_number: phoneJson?.display_phone_number,
      business_name: phoneJson?.verified_name,
      subscribed: subJson,
    }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "internal", message: String(e) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});