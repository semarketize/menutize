import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      ...corsHeaders,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
}

/**
 * KPIs agregados de pagamentos para o painel super_admin.
 * Restrito a super_admin. Aceita ?days=30 (default 30, max 365).
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing Authorization" }, { status: 401 });
    }
    const authClient = createClient(SUPABASE_URL, SERVICE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonResponse({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!roleRow) {
      return jsonResponse({ error: "Forbidden — super_admin only" }, { status: 403 });
    }

    const url = new URL(req.url);
    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 365);
    const since = new Date(Date.now() - days * 86_400_000).toISOString();

    const [txRes, recipientsRes, webhooksRes, withdrawalsRes, chargebacksRes, restaurantsRes] =
      await Promise.all([
        admin
          .from("payment_transactions")
          .select(
            "restaurant_id, amount_gross, platform_fee_amount, gateway_fee_amount, transaction_status, payment_method, created_at",
          )
          .gte("created_at", since)
          .limit(10_000),
        admin
          .from("restaurant_payment_recipients")
          .select("restaurant_id, recipient_status, last_synced_at, created_at"),
        admin
          .from("payment_webhooks_log")
          .select("id, event, processed, signature_valid, created_at, provider")
          .eq("provider", "pagarme")
          .gte("created_at", since)
          .limit(5_000),
        admin
          .from("pagarme_withdrawals")
          .select("amount, status, created_at")
          .gte("created_at", since)
          .limit(2_000),
        admin
          .from("orders")
          .select("id, restaurant_id, total_amount, payment_chargeback_at")
          .not("payment_chargeback_at", "is", null)
          .gte("payment_chargeback_at", since)
          .limit(2_000),
        admin.from("restaurants").select("id, name, slug"),
      ]);

    if (txRes.error) throw txRes.error;
    if (recipientsRes.error) throw recipientsRes.error;
    if (webhooksRes.error) throw webhooksRes.error;
    if (withdrawalsRes.error) throw withdrawalsRes.error;
    if (chargebacksRes.error) throw chargebacksRes.error;
    if (restaurantsRes.error) throw restaurantsRes.error;

    const txs = txRes.data || [];
    const recipients = recipientsRes.data || [];
    const webhooks = webhooksRes.data || [];
    const withdrawals = withdrawalsRes.data || [];
    const chargebacks = chargebacksRes.data || [];
    const restaurants = restaurantsRes.data || [];
    const restaurantMap = new Map(restaurants.map((r) => [r.id, r]));

    // ---- Transações
    const paidTxs = txs.filter((t) =>
      ["paid", "captured", "approved"].includes(String(t.transaction_status)),
    );
    const gmv = paidTxs.reduce((acc, t) => acc + Number(t.amount_gross || 0), 0);
    const platformFees = paidTxs.reduce(
      (acc, t) => acc + Number(t.platform_fee_amount || 0),
      0,
    );
    const gatewayFees = paidTxs.reduce(
      (acc, t) => acc + Number(t.gateway_fee_amount || 0),
      0,
    );
    const ticketAvg = paidTxs.length > 0 ? gmv / paidTxs.length : 0;
    const failedCount = txs.filter((t) =>
      ["failed", "cancelled"].includes(String(t.transaction_status)),
    ).length;

    const byMethod: Record<string, { count: number; amount: number }> = {};
    for (const t of paidTxs) {
      const m = String(t.payment_method || "unknown");
      byMethod[m] = byMethod[m] || { count: 0, amount: 0 };
      byMethod[m].count += 1;
      byMethod[m].amount += Number(t.amount_gross || 0);
    }

    // ---- Top restaurantes por GMV
    const byRestaurant: Record<string, { gmv: number; count: number }> = {};
    for (const t of paidTxs) {
      const id = String(t.restaurant_id);
      byRestaurant[id] = byRestaurant[id] || { gmv: 0, count: 0 };
      byRestaurant[id].gmv += Number(t.amount_gross || 0);
      byRestaurant[id].count += 1;
    }
    const topRestaurants = Object.entries(byRestaurant)
      .map(([id, v]) => ({
        restaurant_id: id,
        name: restaurantMap.get(id)?.name || "—",
        slug: restaurantMap.get(id)?.slug || null,
        gmv: v.gmv,
        count: v.count,
      }))
      .sort((a, b) => b.gmv - a.gmv)
      .slice(0, 10);

    // ---- Recipients
    const recipientStatusBreakdown: Record<string, number> = {};
    let pendingOver72h = 0;
    const seventy2hAgo = Date.now() - 72 * 3_600_000;
    for (const r of recipients) {
      const s = String(r.recipient_status);
      recipientStatusBreakdown[s] = (recipientStatusBreakdown[s] || 0) + 1;
      if (
        ["affiliation", "registration", "under_review"].includes(s) &&
        r.created_at &&
        new Date(r.created_at).getTime() < seventy2hAgo
      ) {
        pendingOver72h += 1;
      }
    }

    // ---- Webhooks
    const totalWebhooks = webhooks.length;
    const processed = webhooks.filter((w) => w.processed).length;
    const unsigned = webhooks.filter((w) => w.signature_valid === false).length;
    const last24hPending = webhooks.filter(
      (w) =>
        !w.processed &&
        new Date(w.created_at).getTime() > Date.now() - 86_400_000,
    ).length;

    // ---- Saques
    const withdrawTotals = withdrawals.reduce(
      (acc, w) => {
        const amt = Number(w.amount || 0);
        acc.total += amt;
        if (w.status === "pending") acc.pending += amt;
        if (w.status === "failed") acc.failed += amt;
        if (w.status === "completed" || w.status === "transferred") acc.completed += amt;
        return acc;
      },
      { total: 0, pending: 0, failed: 0, completed: 0 },
    );

    // ---- Chargebacks
    const chargebackAmount = chargebacks.reduce(
      (acc, c) => acc + Number(c.total_amount || 0),
      0,
    );
    const chargebackRate = paidTxs.length > 0
      ? (chargebacks.length / paidTxs.length) * 100
      : 0;

    // ---- Alertas críticos
    const alerts: Array<{ kind: string; message: string; severity: "warn" | "critical" }> = [];
    if (last24hPending > 10) {
      alerts.push({
        kind: "webhooks_pending",
        message: `${last24hPending} webhooks Pagar.me não processados nas últimas 24h.`,
        severity: "critical",
      });
    }
    if (unsigned > 0) {
      alerts.push({
        kind: "webhooks_unsigned",
        message: `${unsigned} webhooks com assinatura inválida — verifique PAGARME_WEBHOOK_SECRET.`,
        severity: "critical",
      });
    }
    if (pendingOver72h > 0) {
      alerts.push({
        kind: "recipients_stuck",
        message: `${pendingOver72h} recebedores em análise há mais de 72h.`,
        severity: "warn",
      });
    }
    const refused = recipientStatusBreakdown.refused || 0;
    const suspended =
      (recipientStatusBreakdown.suspended || 0) + (recipientStatusBreakdown.blocked || 0);
    if (refused > 0) {
      alerts.push({
        kind: "recipients_refused",
        message: `${refused} recebedores recusados pela Pagar.me.`,
        severity: "critical",
      });
    }
    if (suspended > 0) {
      alerts.push({
        kind: "recipients_suspended",
        message: `${suspended} recebedores suspensos/bloqueados.`,
        severity: "critical",
      });
    }
    if (chargebacks.length > 0) {
      alerts.push({
        kind: "chargebacks_open",
        message: `${chargebacks.length} chargebacks no período.`,
        severity: chargebacks.length > 5 ? "critical" : "warn",
      });
    }
    if (withdrawTotals.failed > 0) {
      alerts.push({
        kind: "withdraws_failed",
        message: `R$ ${withdrawTotals.failed.toFixed(2)} em saques com falha.`,
        severity: "warn",
      });
    }

    return jsonResponse({
      generated_at: new Date().toISOString(),
      period_days: days,
      kpis: {
        gmv,
        platform_fees: platformFees,
        gateway_fees: gatewayFees,
        ticket_avg: ticketAvg,
        paid_count: paidTxs.length,
        failed_count: failedCount,
        chargeback_amount: chargebackAmount,
        chargeback_rate: chargebackRate,
      },
      methods: byMethod,
      top_restaurants: topRestaurants,
      recipients: {
        total: recipients.length,
        breakdown: recipientStatusBreakdown,
        pending_over_72h: pendingOver72h,
      },
      webhooks: {
        total: totalWebhooks,
        processed,
        unsigned,
        pending_24h: last24hPending,
        signature_invalid_rate:
          totalWebhooks > 0 ? (unsigned / totalWebhooks) * 100 : 0,
        processed_rate:
          totalWebhooks > 0 ? (processed / totalWebhooks) * 100 : 0,
      },
      withdrawals: withdrawTotals,
      alerts,
    });
  } catch (err) {
    console.error("[superadmin-payments-summary] error", err);
    return jsonResponse(
      { error: (err as Error).message || "Internal error" },
      { status: 500 },
    );
  }
});