// Retorna config pública do Embedded Signup do WhatsApp (App ID + Config ID).
// Pública: o frontend precisa para abrir o popup oficial do Facebook.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const app_id = Deno.env.get("META_APP_ID") || "";
  const config_id = Deno.env.get("META_WHATSAPP_CONFIG_ID") || "";
  const graph_version = Deno.env.get("META_GRAPH_API_VERSION") || "v25.0";

  return new Response(
    JSON.stringify({ app_id, config_id, graph_version }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});