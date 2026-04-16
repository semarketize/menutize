import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MP_PUBLIC_KEY = Deno.env.get("MERCADOPAGO_PUBLIC_KEY") || "";
const MP_ENV = (Deno.env.get("MERCADOPAGO_ENVIRONMENT") || "sandbox").toLowerCase();

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  return new Response(JSON.stringify({
    public_key: MP_PUBLIC_KEY,
    environment: MP_ENV,
  }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
});
