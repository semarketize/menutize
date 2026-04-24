import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

/**
 * Job server-side de saque automático Pagar.me.
 *
 * Para cada configuração ativa (`pagarme_auto_withdraw_settings.enabled = true`):
 *   1. Verifica se hoje é o dia esperado (frequency=daily ou weekday match).
 *   2. Garante que ainda não rodou hoje (idempotência via `last_run_at`).
 *   3. Consulta saldo do recebedor na Pagar.me.
 *   4. Se `available >= min_balance`, dispara saque (mesma rota de
 *      `pagarme-withdraw`) e persiste em `pagarme_withdrawals`.
 *   5. Loga TODA tentativa em `pagarme_auto_withdraw_runs` (success/skipped/failed)
 *      e atualiza `last_run_status`/`last_run_reason` no settings.
 *
 * Triggers aceitos:
 *   - GET/POST sem body: roda para todos elegíveis (cron).
 *   - POST `{ restaurant_id }`: força execução manual (precisa super_admin
 *     ou dono do restaurante via Authorization).
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;
const CRON_SECRET = Deno.env.get("PAGARME_AUTO_WITHDRAW_CRON_SECRET") || "";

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

type SettingsRow = {
  restaurant_id: string;
  enabled: boolean;
  frequency: string;
  weekday: number;
  min_balance: number;
  last_run_at: string | null;
};

type RecipientRow = {
  external_recipient_id: string | null;
  bank_account_masked: string | null;
  bank_name: string | null;
  account_holder_name: string | null;
};

type RunOutcome = {
  status: "success" | "skipped" | "failed";
  reason: string | null;
  available_balance: number | null;
  amount_requested: number | null;
  withdrawal_id: string | null;
  external_withdrawal_id: string | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
};

function isEligibleToday(s: SettingsRow): { eligible: boolean; reason?: string } {
  if (!s.enabled) return { eligible: false, reason: "disabled" };
  const now = new Date();
  const weekday = now.getUTCDay(); // 0=dom..6=sáb (suficiente para diferenciar dia)
  if (s.frequency === "daily") {
    // Pula fins de semana — TED não compensa.
    if (weekday === 0 || weekday === 6) return { eligible: false, reason: "weekend" };
  } else if (s.frequency === "weekly") {
    if (weekday !== s.weekday) return { eligible: false, reason: "wrong_day" };
  } else {
    return { eligible: false, reason: "frequency_off" };
  }
  // Idempotência: já rodou hoje?
  if (s.last_run_at) {
    const last = new Date(s.last_run_at);
    if (
      last.getUTCFullYear() === now.getUTCFullYear() &&
      last.getUTCMonth() === now.getUTCMonth() &&
      last.getUTCDate() === now.getUTCDate()
    ) {
      return { eligible: false, reason: "already_ran_today" };
    }
  }
  return { eligible: true };
}

async function fetchBalance(recipientId: string): Promise<{ available: number; raw: unknown }> {
  const resp = await fetch(
    `https://api.pagar.me/core/v5/recipients/${recipientId}/balance`,
    { headers: { accept: "application/json", authorization: authHeader() } },
  );
  const text = await resp.text();
  const json = text ? JSON.parse(text) : {};
  if (!resp.ok) {
    throw new Error(json?.message || `balance error ${resp.status}`);
  }
  const cents = Number(json?.available_amount ?? 0);
  return { available: cents / 100, raw: json };
}

async function postWithdraw(recipientId: string, amountBRL: number) {
  const amountCents = Math.round(amountBRL * 100);
  const resp = await fetch(
    `https://api.pagar.me/core/v5/recipients/${recipientId}/withdrawals`,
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
  const text = await resp.text();
  const json = text ? JSON.parse(text) : {};
  return { ok: resp.ok, status: resp.status, json };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = SupabaseClient<any, any, any>;

async function runForRestaurant(
  admin: AdminClient,
  s: SettingsRow,
  triggerSource: "cron" | "manual",
): Promise<RunOutcome> {
  // Skip checks (frequency/idempotência) só se for cron. Manual ignora.
  if (triggerSource === "cron") {
    const elig = isEligibleToday(s);
    if (!elig.eligible) {
      return {
        status: "skipped",
        reason: elig.reason!,
        available_balance: null,
        amount_requested: null,
        withdrawal_id: null,
        external_withdrawal_id: null,
        error_message: null,
        metadata: { frequency: s.frequency, weekday: s.weekday },
      };
    }
  }

  // Recebedor.
  const { data: recipient } = (await admin
    .from("restaurant_payment_recipients")
    .select("external_recipient_id, bank_account_masked, bank_name, account_holder_name")
    .eq("restaurant_id", s.restaurant_id)
    .maybeSingle()) as { data: RecipientRow | null };

  if (!recipient?.external_recipient_id) {
    return {
      status: "skipped",
      reason: "no_recipient",
      available_balance: null,
      amount_requested: null,
      withdrawal_id: null,
      external_withdrawal_id: null,
      error_message: null,
      metadata: {},
    };
  }

  // Saldo.
  let available = 0;
  let balanceRaw: unknown = null;
  try {
    const r = await fetchBalance(recipient.external_recipient_id);
    available = r.available;
    balanceRaw = r.raw;
  } catch (err) {
    return {
      status: "failed",
      reason: "balance_error",
      available_balance: null,
      amount_requested: null,
      withdrawal_id: null,
      external_withdrawal_id: null,
      error_message: (err as Error).message,
      metadata: {},
    };
  }

  if (available < Math.max(s.min_balance, MIN_AMOUNT_BRL)) {
    return {
      status: "skipped",
      reason: "below_min_balance",
      available_balance: available,
      amount_requested: null,
      withdrawal_id: null,
      external_withdrawal_id: null,
      error_message: null,
      metadata: { min_balance: s.min_balance },
    };
  }

  // Dispara saque integral do disponível.
  const amount = available;
  const apiResp = await postWithdraw(recipient.external_recipient_id, amount);

  if (!apiResp.ok) {
    const message =
      apiResp.json?.message || apiResp.json?.errors?.[0]?.message || `Pagar.me ${apiResp.status}`;
    // Persiste tentativa falhada também em pagarme_withdrawals para auditoria.
    const { data: failedRow } = (await admin
      .from("pagarme_withdrawals")
      .insert({
        restaurant_id: s.restaurant_id,
        amount,
        fee: 0,
        status: "failed",
        failure_reason: message,
        bank_account_snapshot: {
          account_holder_name: recipient.account_holder_name,
          bank_name: recipient.bank_name,
          bank_account_masked: recipient.bank_account_masked,
        },
        metadata: { error: apiResp.json, source: "auto" },
      })
      .select("id")
      .maybeSingle()) as { data: { id: string } | null };

    return {
      status: "failed",
      reason: "api_error",
      available_balance: available,
      amount_requested: amount,
      withdrawal_id: failedRow?.id ?? null,
      external_withdrawal_id: null,
      error_message: message,
      metadata: { api: apiResp.json },
    };
  }

  const fee = typeof apiResp.json?.fee === "number" ? Math.round(apiResp.json.fee) / 100 : 0;
  const externalId = apiResp.json?.id ? String(apiResp.json.id) : null;
  const status = String(apiResp.json?.status || "pending").toLowerCase();

  const { data: inserted, error: insertErr } = (await admin
    .from("pagarme_withdrawals")
    .insert({
      restaurant_id: s.restaurant_id,
      external_withdrawal_id: externalId,
      amount,
      fee,
      status,
      bank_account_snapshot: {
        account_holder_name: recipient.account_holder_name,
        bank_name: recipient.bank_name,
        bank_account_masked: recipient.bank_account_masked,
      },
      metadata: { pagarme: apiResp.json, source: "auto" },
    })
    .select("id")
    .maybeSingle()) as { data: { id: string } | null; error: unknown };

  if (insertErr) console.error("[auto-withdraw] insert", insertErr);

  return {
    status: "success",
    reason: null,
    available_balance: available,
    amount_requested: amount,
    withdrawal_id: inserted?.id ?? null,
    external_withdrawal_id: externalId,
    error_message: null,
    metadata: { balance: balanceRaw, withdraw: apiResp.json },
  };
}

async function logRun(
  admin: AdminClient,
  restaurantId: string,
  triggerSource: "cron" | "manual",
  outcome: RunOutcome,
) {
  await admin.from("pagarme_auto_withdraw_runs").insert({
    restaurant_id: restaurantId,
    trigger_source: triggerSource,
    status: outcome.status,
    reason: outcome.reason,
    available_balance: outcome.available_balance,
    min_balance: null,
    amount_requested: outcome.amount_requested,
    withdrawal_id: outcome.withdrawal_id,
    external_withdrawal_id: outcome.external_withdrawal_id,
    error_message: outcome.error_message,
    metadata: outcome.metadata,
  });

  // Atualiza estado da config (last_run_at apenas se realmente tentou — não em "wrong_day").
  const shouldStamp =
    outcome.status !== "skipped" ||
    (outcome.reason !== "wrong_day" &&
      outcome.reason !== "weekend" &&
      outcome.reason !== "frequency_off" &&
      outcome.reason !== "disabled");

  await admin
    .from("pagarme_auto_withdraw_settings")
    .update({
      last_run_status: outcome.status,
      last_run_reason: outcome.reason,
      ...(shouldStamp ? { last_run_at: new Date().toISOString() } : {}),
    })
    .eq("restaurant_id", restaurantId);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY) as AdminClient;
    const url = new URL(req.url);
    const headerSecret = req.headers.get("x-cron-secret") || url.searchParams.get("secret");
    const body = await req.json().catch(() => ({}));
    const targetRestaurant: string | undefined = body?.restaurant_id;

    let triggerSource: "cron" | "manual" = "cron";
    let allowed = false;

    if (CRON_SECRET && headerSecret === CRON_SECRET) {
      allowed = true;
      triggerSource = "cron";
    } else {
      // Tenta autorização via JWT (super_admin ou dono).
      const authHeaderValue = req.headers.get("Authorization");
      if (!authHeaderValue) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }
      const userClient = createClient(SUPABASE_URL, SERVICE_KEY, {
        global: { headers: { Authorization: authHeaderValue } },
      });
      const { data: userData } = await userClient.auth.getUser();
      if (!userData?.user) return jsonResponse({ error: "Unauthorized" }, { status: 401 });

      const { data: roleRow } = await admin
        .from("user_roles")
        .select("role")
        .eq("user_id", userData.user.id)
        .eq("role", "super_admin")
        .maybeSingle();

      if (roleRow) {
        allowed = true;
      } else if (targetRestaurant) {
        const { data: own } = await admin
          .from("restaurants")
          .select("id")
          .eq("id", targetRestaurant)
          .eq("owner_id", userData.user.id)
          .maybeSingle();
        allowed = !!own;
      }
      triggerSource = "manual";
    }

    if (!allowed) return jsonResponse({ error: "Forbidden" }, { status: 403 });

    // Carrega configs alvo.
    let q = admin
      .from("pagarme_auto_withdraw_settings")
      .select("restaurant_id, enabled, frequency, weekday, min_balance, last_run_at");
    if (triggerSource === "cron") {
      q = q.eq("enabled", true);
    }
    if (targetRestaurant) {
      q = q.eq("restaurant_id", targetRestaurant);
    }
    const { data: settings, error: settingsErr } = await q;
    if (settingsErr) throw settingsErr;

    const results: Array<{ restaurant_id: string; outcome: RunOutcome }> = [];
    for (const s of (settings || []) as SettingsRow[]) {
      try {
        const outcome = await runForRestaurant(admin, s, triggerSource);
        await logRun(admin, s.restaurant_id, triggerSource, outcome);
        results.push({ restaurant_id: s.restaurant_id, outcome });
      } catch (err) {
        const outcome: RunOutcome = {
          status: "failed",
          reason: "unexpected_error",
          available_balance: null,
          amount_requested: null,
          withdrawal_id: null,
          external_withdrawal_id: null,
          error_message: (err as Error).message,
          metadata: {},
        };
        await logRun(admin, s.restaurant_id, triggerSource, outcome);
        results.push({ restaurant_id: s.restaurant_id, outcome });
      }
    }

    return jsonResponse({
      ok: true,
      processed: results.length,
      trigger_source: triggerSource,
      results,
    });
  } catch (err) {
    console.error("[pagarme-auto-withdraw-cron] fatal", err);
    return jsonResponse({ error: (err as Error).message || "Internal error" }, { status: 500 });
  }
});