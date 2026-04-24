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

/**
 * Lista saques locais e, opcionalmente, sincroniza com a Pagar.me para refletir
 * status mais recente (transferred/failed) sem esperar webhook.
 */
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
    const sync = url.searchParams.get("sync") === "1";
    if (!restaurantId) return jsonResponse({ error: "restaurant_id required" }, { status: 400 });

    const { data: ownership } = await supabase
      .from("restaurants")
      .select("id")
      .eq("id", restaurantId)
      .eq("owner_id", userData.user.id)
      .maybeSingle();
    if (!ownership) return jsonResponse({ error: "Forbidden" }, { status: 403 });

    if (sync) {
      const { data: recipient } = await supabase
        .from("restaurant_payment_recipients")
        .select("external_recipient_id")
        .eq("restaurant_id", restaurantId)
        .maybeSingle();

      if (recipient?.external_recipient_id) {
        const apiResp = await fetch(
          `https://api.pagar.me/core/v5/recipients/${recipient.external_recipient_id}/withdrawals?size=50`,
          { headers: { accept: "application/json", authorization: authHeader() } },
        );
        if (apiResp.ok) {
          const apiJson = await apiResp.json().catch(() => ({}));
          const remote = Array.isArray(apiJson?.data) ? apiJson.data : [];
          for (const w of remote) {
            const id = String(w?.id || "");
            if (!id) continue;
            await supabase
              .from("pagarme_withdrawals")
              .update({
                status: String(w?.status || "pending").toLowerCase(),
                processed_at:
                  w?.status === "transferred" || w?.status === "failed"
                    ? new Date().toISOString()
                    : null,
                metadata: { pagarme: w },
              })
              .eq("external_withdrawal_id", id)
              .eq("restaurant_id", restaurantId);
          }
        }
      }
    }

    const { data: rows, error } = await supabase
      .from("pagarme_withdrawals")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("requested_at", { ascending: false })
      .limit(100);

    if (error) return jsonResponse({ error: error.message }, { status: 500 });

    return jsonResponse({ withdrawals: rows || [] });
  } catch (err) {
    console.error("[pagarme-list-withdrawals] error", err);
    return jsonResponse({ error: (err as Error).message || "Internal error" }, { status: 500 });
  }
});