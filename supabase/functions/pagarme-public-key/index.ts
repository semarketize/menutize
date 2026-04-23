const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PAGARME_PUBLIC_KEY = Deno.env.get("PAGARME_PUBLIC_KEY") || "";

Deno.serve((req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  return new Response(JSON.stringify({ public_key: PAGARME_PUBLIC_KEY }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });
});