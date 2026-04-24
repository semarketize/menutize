import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { ...corsHeaders, "content-type": "application/json", ...(init.headers || {}) },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeaderValue = req.headers.get("Authorization");
    if (!authHeaderValue) return jsonResponse({ error: "Missing Authorization" }, { status: 401 });

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
      global: { headers: { Authorization: authHeaderValue } },
    });
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) return jsonResponse({ error: "Unauthorized" }, { status: 401 });

    const url = new URL(req.url);
    const restaurantId = url.searchParams.get("restaurant_id");
    if (!restaurantId) return jsonResponse({ error: "restaurant_id required" }, { status: 400 });

    // Ownership: dono do restaurante OU super_admin.
    const { data: ownership } = await supabase
      .from("restaurants")
      .select("id")
      .eq("id", restaurantId)
      .eq("owner_id", userData.user.id)
      .maybeSingle();
    if (!ownership) {
      const adminClient = createClient(SUPABASE_URL, SERVICE_KEY);
      const { data: roleRow } = await adminClient
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id)
        .eq("role", "super_admin")
        .maybeSingle();
      if (!roleRow) return jsonResponse({ error: "Forbidden" }, { status: 403 });
    }

    const { data: recipient } = await supabase
      .from("restaurant_payment_recipients")
      .select("external_recipient_id, bank_account_masked")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!recipient?.external_recipient_id) {
      return jsonResponse({
        available_amount: 0,
        waiting_funds_amount: 0,
        transferred_amount: 0,
        bank_account_masked: null,
        updated_at: new Date().toISOString(),
        no_recipient: true,
      });
    }

    const balanceResp = await fetch(
      `https://api.pagar.me/core/v5/recipients/${recipient.external_recipient_id}/balance`,
      { headers: { accept: "application/json", authorization: authHeader() } },
    );
    const balanceText = await balanceResp.text();
    const balanceJson = balanceText ? JSON.parse(balanceText) : {};

    if (!balanceResp.ok) {
      console.error("[pagarme-balance] api error", balanceResp.status, balanceJson);
      return jsonResponse(
        { error: balanceJson?.message || `Pagar.me ${balanceResp.status}` },
        { status: 502 },
      );
    }

    // Pagar.me devolve em centavos.
    const toBRL = (cents: unknown) =>
      typeof cents === "number" ? Math.round(cents) / 100 : 0;

    return jsonResponse({
      available_amount: toBRL(balanceJson?.available_amount),
      waiting_funds_amount: toBRL(balanceJson?.waiting_funds_amount),
      transferred_amount: toBRL(balanceJson?.transferred_amount),
      currency: balanceJson?.currency || "BRL",
      bank_account_masked: recipient.bank_account_masked || null,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[pagarme-balance] error", err);
    return jsonResponse({ error: (err as Error).message || "Internal error" }, { status: 500 });
  }
});