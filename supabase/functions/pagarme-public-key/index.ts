import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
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