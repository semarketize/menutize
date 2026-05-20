import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
const PAGARME_PUBLIC_KEY = Deno.env.get("PAGARME_PUBLIC_KEY") || "";

Deno.serve((req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return corsPreflight(req);
  }

  return new Response(JSON.stringify({ public_key: PAGARME_PUBLIC_KEY }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });
});