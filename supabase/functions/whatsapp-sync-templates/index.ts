// Mantido por compatibilidade. Para Z-API, não há sincronização de templates oficiais.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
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
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: rest } = await admin.from("restaurants").select("owner_id").eq("id", restaurant_id).maybeSingle();
    if (!rest || rest.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: corsHeaders });
    }

    const { data: integ } = await admin.from("whatsapp_integrations")
      .select("provider,connection_status").eq("restaurant_id", restaurant_id).maybeSingle();
    if (!integ) return new Response(JSON.stringify({ error: "not_connected" }), { status: 400, headers: corsHeaders });

    await admin.from("whatsapp_integrations")
      .update({ last_synced_at: new Date().toISOString(), last_error: null })
      .eq("restaurant_id", restaurant_id);

    return new Response(JSON.stringify({ success: true, synced: 0, provider: integ.provider, connection_status: integ.connection_status }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[whatsapp-sync-templates] error", e);
    return new Response(JSON.stringify({ error: "internal_error" }), { status: 500, headers: corsHeaders });
  }
});
