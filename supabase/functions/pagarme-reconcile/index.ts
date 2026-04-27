/**
 * pagarme-reconcile
 * -----------------
 * Rotina periódica de reconciliação contra a Pagar.me. Para cada restaurante
 * com recipient ativo, varre pedidos potencialmente divergentes (status
 * `awaiting_payment` ou pagamentos online recentes ainda não confirmados) e
 * consulta o estado real na Pagar.me. Quando há divergência:
 *
 * 1. Atualiza `orders` (payment_status, status, timestamps, IDs externos).
 * 2. Sincroniza a linha correspondente em `payment_transactions`.
 * 3. Lança o `cash_movement` (deposit) no caixa aberto, se faltar.
 * 4. Atualiza o snapshot de saldo do recipient
 *    (`restaurant_payment_recipients.recipient_metadata.last_balance_snapshot`).
 *
 * Tudo é registrado em `pagarme_reconciliation_runs` para auditoria.
 *
 * Disparos suportados:
 *  - `cron`         → header `x-cron-secret: PAGARME_AUTO_WITHDRAW_CRON_SECRET`
 *                     (reutilizamos o secret já existente de cron Pagar.me).
 *  - `manual`       → JWT super_admin; opcionalmente filtra por `restaurant_id`.
 *
 * Configuração:
 *  - `verify_jwt = false` (validação manual em código).
 *  - Limites por execução evitam estouro: `MAX_RESTAURANTS=50`, `MAX_ORDERS_PER_RESTAURANT=40`.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;
const CRON_SECRET = Deno.env.get("PAGARME_AUTO_WITHDRAW_CRON_SECRET") || "";

const MAX_RESTAURANTS = 50;
const MAX_ORDERS_PER_RESTAURANT = 40;
/** Janela máxima de varredura (em horas). */
const WINDOW_HOURS = 72;

type ReconcileSummary = {
  restaurant_id: string;
  restaurant_name: string | null;
  orders_scanned: number;
  orders_updated: number;
  divergences_found: number;
  cash_movements_created: number;
  balance_snapshot: {
    available_amount: number;
    waiting_funds_amount: number;
    transferred_amount: number;
  } | null;
  errors: string[];
};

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

function pagarmeAuthHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

async function pagarmeFetch(path: string) {
  const resp = await fetch(`https://api.pagar.me/core/v5${path}`, {
    headers: { accept: "application/json", authorization: pagarmeAuthHeader() },
  });
  const text = await resp.text();
  let json: any = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!resp.ok) {
    const msg = json?.message || json?.errors?.[0]?.message || `Pagar.me ${resp.status}`;
    const err = new Error(msg) as Error & { status?: number; body?: unknown };
    err.status = resp.status;
    err.body = json;
    throw err;
  }
  return json;
}

/** Mapeia o status retornado por GET /orders/:id → estado interno. */
function mapProviderStatus(rawStatus: string | null | undefined): {
  payment_status: "paid" | "failed" | "expired" | "refunded" | "awaiting_payment";
  order_status?: "confirmed" | "cancelled";
  timestampField?: string;
  transaction_status:
    | "paid"
    | "failed"
    | "cancelled"
    | "refunded"
    | "chargeback"
    | "pending";
  transaction_timestampField?: string;
} {
  const s = String(rawStatus || "").toLowerCase();
  if (["paid", "captured", "succeeded", "success"].includes(s)) {
    return {
      payment_status: "paid",
      order_status: "confirmed",
      timestampField: "paid_at",
      transaction_status: "paid",
      transaction_timestampField: "paid_at",
    };
  }
  if (["chargeback", "chargedback"].includes(s)) {
    return {
      payment_status: "refunded",
      timestampField: "payment_chargeback_at",
      transaction_status: "chargeback",
      transaction_timestampField: "chargeback_at",
    };
  }
  if (["refunded", "partial_refunded", "partially_refunded"].includes(s)) {
    return {
      payment_status: "refunded",
      timestampField: "payment_refunded_at",
      transaction_status: "refunded",
      transaction_timestampField: "refunded_at",
    };
  }
  if (["canceled", "cancelled", "voided"].includes(s)) {
    return {
      payment_status: "failed",
      order_status: "cancelled",
      timestampField: "payment_cancelled_at",
      transaction_status: "cancelled",
      transaction_timestampField: "cancelled_at",
    };
  }
  if (["expired", "overdue"].includes(s)) {
    return {
      payment_status: "expired",
      order_status: "cancelled",
      timestampField: "payment_failed_at",
      transaction_status: "failed",
      transaction_timestampField: "failed_at",
    };
  }
  if (["failed", "refused", "declined", "rejected", "denied"].includes(s)) {
    return {
      payment_status: "failed",
      order_status: "cancelled",
      timestampField: "payment_failed_at",
      transaction_status: "failed",
      transaction_timestampField: "failed_at",
    };
  }
  return { payment_status: "awaiting_payment", transaction_status: "pending" };
}

/**
 * Fonte de verdade local que indica que o pedido pode estar divergente:
 * `awaiting_payment` há mais que alguns minutos OU pedidos pagos sem
 * `paid_at` (corrupção rara). Limitamos a janela de 72h para não martelar a API.
 */
async function loadCandidateOrders(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  restaurantId: string,
) {
  const since = new Date(Date.now() - WINDOW_HOURS * 3_600_000).toISOString();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, restaurant_id, total_amount, payment_status, status, payment_method, payment_external_checkout_id, payment_external_charge_id, payment_external_pix_id, payment_details, payment_split_snapshot, paid_at, customer_phone, customer_name, payment_chargeback_at, payment_refunded_at, payment_failed_at, payment_cancelled_at, created_at",
    )
    .eq("restaurant_id", restaurantId)
    .eq("payment_gateway_provider", "pagarme")
    .not("payment_external_checkout_id", "is", null)
    .in("payment_status", ["awaiting_payment", "paid"])
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(MAX_ORDERS_PER_RESTAURANT);
  if (error) throw error;
  return data || [];
}

/** Sincroniza um pedido contra a Pagar.me. Devolve diff aplicado (ou null). */
async function reconcileOrder(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  // deno-lint-ignore no-explicit-any
  order: any,
): Promise<{
  changed: boolean;
  cashMovementCreated: boolean;
  previousStatus: string | null;
  newStatus: string | null;
}> {
  let providerOrder: any;
  try {
    providerOrder = await pagarmeFetch(
      `/orders/${order.payment_external_checkout_id}`,
    );
  } catch (err) {
    // 404 → ordem some no provedor; consideramos "expirada" se já passou tempo.
    if ((err as { status?: number })?.status === 404) {
      const ageMs = Date.now() - new Date(order.created_at).getTime();
      if (
        order.payment_status === "awaiting_payment" &&
        ageMs > 60 * 60_000 // > 1h
      ) {
        await supabase
          .from("orders")
          .update({
            payment_status: "expired",
            status: "cancelled",
            payment_failed_at: order.payment_failed_at ?? new Date().toISOString(),
            payment_details: {
              ...((order.payment_details as Record<string, unknown> | null) ?? {}),
              reconciliation_note: "Pedido inexistente na Pagar.me (404).",
              last_reconciled_at: new Date().toISOString(),
            },
          })
          .eq("id", order.id);
        return {
          changed: true,
          cashMovementCreated: false,
          previousStatus: order.payment_status,
          newStatus: "expired",
        };
      }
      return {
        changed: false,
        cashMovementCreated: false,
        previousStatus: order.payment_status,
        newStatus: order.payment_status,
      };
    }
    throw err;
  }

  const charge = Array.isArray(providerOrder?.charges)
    ? providerOrder.charges[0]
    : null;
  const lastTx = charge?.last_transaction || null;
  const providerStatus =
    lastTx?.status || charge?.status || providerOrder?.status || null;

  const mapped = mapProviderStatus(providerStatus);
  const previousStatus = (order.payment_status as string | null) ?? null;
  const newStatus = mapped.payment_status;

  const update: Record<string, unknown> = {
    payment_gateway_provider: "pagarme",
    payment_external_charge_id:
      charge?.id || order.payment_external_charge_id || null,
    payment_external_pix_id: lastTx?.id || order.payment_external_pix_id || null,
    payment_details: {
      ...((order.payment_details as Record<string, unknown> | null) ?? {}),
      provider_label: "Pagar.me",
      provider_status: providerStatus,
      last_reconciled_at: new Date().toISOString(),
      reconciliation_source: "pagarme-reconcile",
    },
  };

  if (mapped.payment_status) update.payment_status = mapped.payment_status;
  if (mapped.order_status && newStatus !== "awaiting_payment") {
    update.status = mapped.order_status;
  }
  if (
    mapped.timestampField &&
    !order[mapped.timestampField as keyof typeof order]
  ) {
    update[mapped.timestampField] = new Date().toISOString();
  }

  // Determinismo: só consideramos "mudança" quando o status interno divergiu.
  const statusDivergent = previousStatus !== newStatus;

  // Mesmo sem divergência de status, atualizamos metadata leve apenas em
  // pedidos awaiting_payment (para registrar o último ping).
  const shouldPersist =
    statusDivergent ||
    previousStatus === "awaiting_payment" ||
    (newStatus === "paid" && !order.paid_at);

  if (!shouldPersist) {
    return {
      changed: false,
      cashMovementCreated: false,
      previousStatus,
      newStatus,
    };
  }

  const { error: updateErr } = await supabase
    .from("orders")
    .update(update)
    .eq("id", order.id);
  if (updateErr) throw updateErr;

  // Sincroniza payment_transactions.
  try {
    const { data: existingTx } = await supabase
      .from("payment_transactions")
      .select("*")
      .eq("order_id", order.id)
      .eq("provider", "pagarme")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Extrai a taxa real cobrada pelo gateway. lastTx?.fee vem em centavos.
    const gatewayFeeCents = Number(lastTx?.fee ?? charge?.fee ?? 0) || 0;
    const acquirerName = (lastTx?.acquirer_name as string | undefined) || null;

    const txMetadataPatch = {
      ...((existingTx?.transaction_metadata as Record<string, unknown> | null) ?? {}),
      last_reconciled_at: new Date().toISOString(),
      provider_status: providerStatus,
      reconciliation_source: "pagarme-reconcile",
    };

    const txUpdate: Record<string, unknown> = {
      external_charge_id:
        charge?.id || existingTx?.external_charge_id || null,
      external_checkout_id:
        order.payment_external_checkout_id ||
        existingTx?.external_checkout_id ||
        null,
      external_pix_id:
        lastTx?.id || existingTx?.external_pix_id || null,
      transaction_metadata: txMetadataPatch,
    };
    if (mapped.transaction_status) {
      txUpdate.transaction_status = mapped.transaction_status;
    }

    // Atualiza fee real apenas quando a Pagar.me reportou um valor.
    if (gatewayFeeCents > 0 || (existingTx && Number(existingTx.gateway_fee_amount) === 0)) {
      const feeReais = gatewayFeeCents / 100;
      txUpdate.gateway_fee_amount = feeReais;
      const grossReais = Number(existingTx?.amount_gross ?? order.total_amount ?? 0);
      const platformFeeReais = Number(existingTx?.platform_fee_amount ?? 0);
      txUpdate.amount_net = Math.max(0, grossReais - platformFeeReais - feeReais);
      txUpdate.provider_fee_breakdown = {
        ...((existingTx?.provider_fee_breakdown as Record<string, unknown> | null) ?? {}),
        gateway_fee_cents: gatewayFeeCents,
        acquirer_name: acquirerName,
        synced_via: "reconcile",
        synced_at: new Date().toISOString(),
      };
    }

    if (
      mapped.transaction_timestampField &&
      !existingTx?.[mapped.transaction_timestampField as keyof typeof existingTx]
    ) {
      txUpdate[mapped.transaction_timestampField] = new Date().toISOString();
    }

    if (existingTx) {
      await supabase
        .from("payment_transactions")
        .update(txUpdate)
        .eq("id", existingTx.id);
    } else if (mapped.transaction_status) {
      await supabase.from("payment_transactions").insert({
        order_id: order.id,
        restaurant_id: order.restaurant_id,
        provider: "pagarme",
        amount_gross: Number(order.total_amount) || 0,
        amount_net: Number(order.total_amount) || 0,
        platform_fee_amount: 0,
        gateway_fee_amount: 0,
        payment_method: order.payment_method ?? null,
        transaction_status: mapped.transaction_status,
        split_snapshot:
          (order.payment_split_snapshot as Record<string, unknown> | null) ?? {},
        ...txUpdate,
      });
    }
  } catch (txErr) {
    console.warn("[reconcile] payment_transactions sync failed", {
      order_id: order.id,
      error: (txErr as Error).message,
    });
  }

  // Lança cash_movement se transitou para paid e ainda não há.
  let cashMovementCreated = false;
  if (newStatus === "paid" && previousStatus !== "paid") {
    try {
      const { data: openRegister } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("restaurant_id", order.restaurant_id)
        .eq("status", "open")
        .order("opened_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (openRegister?.id) {
        const reasonLabel =
          order.payment_method === "pix"
            ? `Reconciliação PIX • Pedido #${order.order_number}`
            : `Reconciliação cartão • Pedido #${order.order_number}`;
        const { error: cmErr } = await supabase.from("cash_movements").insert({
          cash_register_id: openRegister.id,
          order_id: order.id,
          type: "deposit",
          amount: Number(order.total_amount) || 0,
          category: "venda_online",
          source: "online_payment",
          reason: reasonLabel,
          operator_id: null,
        });
        if (!cmErr) cashMovementCreated = true;
        else if (!/duplicate|unique/i.test(cmErr.message)) {
          console.error("[reconcile] cash_movement insert error", cmErr);
        }
      }
    } catch (cashErr) {
      console.warn("[reconcile] cash sync failed", (cashErr as Error).message);
    }
  }

  return { changed: true, cashMovementCreated, previousStatus, newStatus };
}

/** Atualiza o snapshot de saldo do recipient (não falha o run se erro). */
async function refreshRecipientBalance(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  // deno-lint-ignore no-explicit-any
  recipient: any,
) {
  if (!recipient?.external_recipient_id) return null;
  try {
    const balance = await pagarmeFetch(
      `/recipients/${recipient.external_recipient_id}/balance`,
    );
    const toBRL = (cents: unknown) =>
      typeof cents === "number" ? Math.round(cents) / 100 : 0;
    const snapshot = {
      available_amount: toBRL(balance?.available_amount),
      waiting_funds_amount: toBRL(balance?.waiting_funds_amount),
      transferred_amount: toBRL(balance?.transferred_amount),
      synced_at: new Date().toISOString(),
    };
    const newMetadata = {
      ...((recipient.recipient_metadata as Record<string, unknown> | null) ?? {}),
      last_balance_snapshot: snapshot,
    };
    await supabase
      .from("restaurant_payment_recipients")
      .update({ recipient_metadata: newMetadata })
      .eq("restaurant_id", recipient.restaurant_id);
    return snapshot;
  } catch (err) {
    console.warn("[reconcile] balance sync failed", {
      restaurant_id: recipient.restaurant_id,
      error: (err as Error).message,
    });
    return null;
  }
}

/** Determina se o caller é autorizado: cron secret OU super_admin. */
async function authorize(req: Request) {
  const url = new URL(req.url);
  const cronSecret =
    req.headers.get("x-cron-secret") || url.searchParams.get("secret");
  if (cronSecret && CRON_SECRET && cronSecret === CRON_SECRET) {
    return { ok: true, source: "cron" as const, userId: null as string | null };
  }

  const auth = req.headers.get("Authorization");
  if (!auth?.startsWith("Bearer ")) {
    return { ok: false, source: null, userId: null, status: 401 };
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
    global: { headers: { Authorization: auth } },
  });
  const { data: userData, error } = await supabase.auth.getUser();
  if (error || !userData?.user) {
    return { ok: false, source: null, userId: null, status: 401 };
  }

  const { data: roleRow } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userData.user.id)
    .eq("role", "super_admin")
    .maybeSingle();
  if (!roleRow) {
    return { ok: false, source: null, userId: userData.user.id, status: 403 };
  }
  return {
    ok: true,
    source: "manual" as const,
    userId: userData.user.id,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const auth = await authorize(req);
  if (!auth.ok) {
    return jsonResponse({ error: "Unauthorized" }, { status: auth.status ?? 401 });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  const startedAt = Date.now();
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const onlyRestaurantId =
    typeof body.restaurant_id === "string" ? body.restaurant_id : null;

  // Carrega recipients ativos (filtrados por restaurant_id se solicitado).
  let recipientQuery = supabase
    .from("restaurant_payment_recipients")
    .select(
      "restaurant_id, external_recipient_id, recipient_status, recipient_metadata, bank_account_masked",
    )
    .not("external_recipient_id", "is", null)
    .order("updated_at", { ascending: false })
    .limit(MAX_RESTAURANTS);
  if (onlyRestaurantId) {
    recipientQuery = recipientQuery.eq("restaurant_id", onlyRestaurantId);
  }
  const { data: recipients, error: recipientsErr } = await recipientQuery;
  if (recipientsErr) {
    return jsonResponse({ error: recipientsErr.message }, { status: 500 });
  }

  const restaurantIds = (recipients || []).map((r) => r.restaurant_id);
  let restaurantsMap = new Map<string, string | null>();
  if (restaurantIds.length) {
    const { data: restaurants } = await supabase
      .from("restaurants")
      .select("id, name")
      .in("id", restaurantIds);
    restaurantsMap = new Map(
      (restaurants || []).map((r) => [r.id as string, (r.name as string) ?? null]),
    );
  }

  const summaries: ReconcileSummary[] = [];
  let totalScanned = 0;
  let totalUpdated = 0;
  let totalDivergences = 0;
  let totalCashMovements = 0;
  let totalErrors = 0;

  for (const recipient of recipients || []) {
    const summary: ReconcileSummary = {
      restaurant_id: recipient.restaurant_id,
      restaurant_name: restaurantsMap.get(recipient.restaurant_id) ?? null,
      orders_scanned: 0,
      orders_updated: 0,
      divergences_found: 0,
      cash_movements_created: 0,
      balance_snapshot: null,
      errors: [],
    };

    try {
      const candidates = await loadCandidateOrders(supabase, recipient.restaurant_id);
      summary.orders_scanned = candidates.length;
      totalScanned += candidates.length;

      for (const order of candidates) {
        try {
          const result = await reconcileOrder(supabase, order);
          if (result.changed) {
            summary.orders_updated += 1;
            totalUpdated += 1;
            if (result.previousStatus !== result.newStatus) {
              summary.divergences_found += 1;
              totalDivergences += 1;
            }
          }
          if (result.cashMovementCreated) {
            summary.cash_movements_created += 1;
            totalCashMovements += 1;
          }
        } catch (orderErr) {
          totalErrors += 1;
          summary.errors.push(
            `order ${order.id}: ${(orderErr as Error).message}`,
          );
          console.error("[reconcile] order failed", {
            order_id: order.id,
            error: (orderErr as Error).message,
          });
        }
      }

      summary.balance_snapshot = (await refreshRecipientBalance(
        supabase,
        recipient,
      )) as ReconcileSummary["balance_snapshot"];
    } catch (restaurantErr) {
      totalErrors += 1;
      summary.errors.push((restaurantErr as Error).message);
      console.error("[reconcile] restaurant failed", {
        restaurant_id: recipient.restaurant_id,
        error: (restaurantErr as Error).message,
      });
    }

    summaries.push(summary);
  }

  const finishedAt = Date.now();
  const status = totalErrors === 0 ? "success" : totalUpdated > 0 ? "partial" : "failed";

  try {
    await supabase.from("pagarme_reconciliation_runs").insert({
      trigger_source: auth.source,
      status,
      duration_ms: finishedAt - startedAt,
      restaurants_scanned: (recipients || []).length,
      orders_scanned: totalScanned,
      orders_updated: totalUpdated,
      divergences_found: totalDivergences,
      cash_movements_created: totalCashMovements,
      errors_count: totalErrors,
      finished_at: new Date(finishedAt).toISOString(),
      per_restaurant: summaries as unknown as Record<string, unknown>[],
    });
  } catch (auditErr) {
    console.error("[reconcile] audit insert failed", auditErr);
  }

  return jsonResponse({
    ok: true,
    status,
    duration_ms: finishedAt - startedAt,
    restaurants_scanned: (recipients || []).length,
    orders_scanned: totalScanned,
    orders_updated: totalUpdated,
    divergences_found: totalDivergences,
    cash_movements_created: totalCashMovements,
    errors_count: totalErrors,
    per_restaurant: summaries,
  });
});
