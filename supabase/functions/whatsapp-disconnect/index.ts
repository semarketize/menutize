// Remove a conexão WhatsApp de um restaurante.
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
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: corsHeaders });

    const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: corsHeaders });

    const { restaurant_id } = await req.json();
    if (!restaurant_id) return new Response(JSON.stringify({ error: "missing" }), { status: 400, headers: corsHeaders });

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: rest } = await admin.from("restaurants").select("owner_id").eq("id", restaurant_id).maybeSingle();
    if (!rest || rest.owner_id !== user.id) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: corsHeaders });

    await admin.from("whatsapp_integrations").update({
      provider: "zapi",
      connection_status: "disconnected",
      status: "disconnected",
      qr_code_url: null,
      qr_code_base64: null,
      provider_instance_id: null,
      provider_client_token: null,
      provider_token: null,
      connected_phone: null,
      last_error: null,
    }).eq("restaurant_id", restaurant_id);
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: corsHeaders });
  }
});
