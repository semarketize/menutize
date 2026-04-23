import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.57.4/cors";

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