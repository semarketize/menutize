import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
import { writeAudit } from "../_shared/audit.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;

const MIN_AMOUNT_BRL = 5;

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
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeaderValue = req.headers.get("Authorization");
    if (!authHeaderValue) return jsonResponse({ error: "Missing Authorization" }, { status: 401 });

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
      global: { headers: { Authorization: authHeaderValue } },
    });
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData?.user) return jsonResponse({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const restaurantId = String(body.restaurant_id || "");
    const amountBRL = Number(body.amount);

    if (!restaurantId) return jsonResponse({ error: "restaurant_id required" }, { status: 400 });
    if (!Number.isFinite(amountBRL) || amountBRL <= 0)
      return jsonResponse({ error: "amount must be > 0" }, { status: 400 });
    if (amountBRL < MIN_AMOUNT_BRL)
      return jsonResponse({ error: `Valor mínimo de saque é R$ ${MIN_AMOUNT_BRL}` }, { status: 400 });

    // Ownership.
    const { data: ownership } = await supabase
      .from("restaurants")
      .select("id")
      .eq("id", restaurantId)
      .eq("owner_id", userData.user.id)
      .maybeSingle();
    if (!ownership) return jsonResponse({ error: "Forbidden" }, { status: 403 });

    const { data: recipient } = await supabase
      .from("restaurant_payment_recipients")
      .select("external_recipient_id, bank_account_masked, bank_name, account_holder_name")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!recipient?.external_recipient_id) {
      return jsonResponse(
        { error: "Conta Pagar.me ainda não está ativa para este restaurante." },
        { status: 400 },
      );
    }

    const amountCents = Math.round(amountBRL * 100);

    const apiResp = await fetch(
      `https://api.pagar.me/core/v5/recipients/${recipient.external_recipient_id}/withdrawals`,
      {
        method: "POST",
        headers: {
          accept: "application/json",
          authorization: authHeader(),
          "content-type": "application/json",
        },
        body: JSON.stringify({ amount: amountCents }),
      },
    );
    const text = await apiResp.text();
    const json = text ? JSON.parse(text) : {};

    if (!apiResp.ok) {
      const message =
        json?.message || json?.errors?.[0]?.message || `Pagar.me ${apiResp.status}`;
      console.error("[pagarme-withdraw] api error", apiResp.status, json);
      // Persiste tentativa falhada para auditoria.
      await supabase.from("pagarme_withdrawals").insert({
        restaurant_id: restaurantId,
        amount: amountBRL,
        fee: 0,
        status: "failed",
        failure_reason: message,
        requested_by: userData.user.id,
        bank_account_snapshot: {
          account_holder_name: recipient.account_holder_name,
          bank_name: recipient.bank_name,
          bank_account_masked: recipient.bank_account_masked,
        },
        metadata: { error: json },
      });
      return jsonResponse({ error: message }, { status: 400 });
    }

    const fee = typeof json?.fee === "number" ? Math.round(json.fee) / 100 : 0;
    const externalId = json?.id ? String(json.id) : null;
    const status = String(json?.status || "pending").toLowerCase();

    const { data: inserted, error: insertErr } = await supabase
      .from("pagarme_withdrawals")
      .insert({
        restaurant_id: restaurantId,
        external_withdrawal_id: externalId,
        amount: amountBRL,
        fee,
        status,
        requested_by: userData.user.id,
        bank_account_snapshot: {
          account_holder_name: recipient.account_holder_name,
          bank_name: recipient.bank_name,
          bank_account_masked: recipient.bank_account_masked,
        },
        metadata: { pagarme: json },
      })
      .select()
      .maybeSingle();

    if (insertErr) console.error("[pagarme-withdraw] insert error", insertErr);

    await writeAudit(req, {
      actor_user_id: userData.user.id,
      actor_role: "admin",
      restaurant_id: restaurantId,
      action: "pagarme.withdraw",
      target_type: "pagarme.withdrawal",
      target_id: inserted?.external_withdrawal_id || inserted?.id || null,
      metadata: { amount_brl: amountBRL },
    });

    return jsonResponse({ ok: true, withdrawal: inserted, pagarme: json });
  } catch (err) {
    console.error("[pagarme-withdraw] error", err);
    return jsonResponse({ error: (err as Error).message || "Internal error" }, { status: 500 });
  }
});