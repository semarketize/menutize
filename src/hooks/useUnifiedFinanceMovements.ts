import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import type { Tables } from "@/integrations/supabase/types";

/**
 * Movimentações financeiras unificadas: junta vendas (payment_transactions)
 * com saques (pagarme_withdrawals) em uma única timeline. Usado na aba
 * "Transações" do Financeiro para conciliação por data/tipo/status.
 *
 * Estratégia: trazemos os últimos N registros de cada tabela respeitando os
 * filtros de data e fazemos merge + ordenação no cliente. Para volumes acima
 * de ~1k itens devemos migrar para uma RPC dedicada com paginação no DB.
 */

export type MovementKind = "sale" | "withdrawal" | "refund" | "chargeback";

export type MovementStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "chargeback"
  | "cancelled"
  | "processing";

export interface UnifiedMovement {
  id: string;
  /** Sempre o created_at — usado para ordenação cronológica. */
  occurred_at: string;
  kind: MovementKind;
  /** "in" = entrada de caixa | "out" = saída de caixa */
  direction: "in" | "out";
  /** Valor absoluto em BRL. O sinal é dado por `direction`. */
  amount: number;
  fee: number;
  net: number;
  status: MovementStatus;
  method: string | null;
  reference: string;
  /** Pagamento original (opcional, só para vendas). */
  order_number: number | null;
  customer_name: string | null;
  /** ID do registro de origem (transaction_id ou withdrawal_id). */
  source_id: string;
  /** Linha original — útil para abrir o drawer de detalhe. */
  raw: Tables<"payment_transactions"> | Tables<"pagarme_withdrawals">;
}

export type MovementKindFilter = "all" | MovementKind;
export type MovementStatusFilter = "all" | MovementStatus;

export interface UnifiedMovementsFilters {
  kind: MovementKindFilter;
  status: MovementStatusFilter;
  /** ISO date inclusive */
  dateFrom?: string;
  /** ISO date inclusive */
  dateTo?: string;
  page: number;
  pageSize: number;
}

export interface UnifiedMovementsResult {
  rows: UnifiedMovement[];
  total: number;
  page: number;
  pageSize: number;
  totals: {
    inflow: number;
    outflow: number;
    fees: number;
    net: number;
  };
}

function mapWithdrawalStatus(s: string | null): MovementStatus {
  switch ((s || "").toLowerCase()) {
    case "paid":
    case "transferred":
      return "paid";
    case "failed":
      return "failed";
    case "cancelled":
      return "cancelled";
    case "processing":
      return "processing";
    default:
      return "pending";
  }
}

function mapTxToMovement(tx: Tables<"payment_transactions"> & {
  order?: { order_number: number | null; customer_name: string | null } | null;
}): UnifiedMovement {
  const amount = Number(tx.amount_gross) || 0;
  const fee =
    (Number(tx.gateway_fee_amount) || 0) + (Number(tx.platform_fee_amount) || 0);
  const isRefund = tx.transaction_status === "refunded";
  const isChargeback = tx.transaction_status === "chargeback";
  const kind: MovementKind = isChargeback
    ? "chargeback"
    : isRefund
    ? "refund"
    : "sale";
  return {
    id: `tx:${tx.id}`,
    source_id: tx.id,
    occurred_at: tx.created_at,
    kind,
    direction: kind === "sale" ? "in" : "out",
    amount,
    fee,
    net: Number(tx.amount_net) || amount - fee,
    status: tx.transaction_status as MovementStatus,
    method: tx.payment_method ?? null,
    reference: tx.external_charge_id || tx.external_payment_id || tx.id,
    order_number: tx.order?.order_number ?? null,
    customer_name: tx.order?.customer_name ?? null,
    raw: tx,
  };
}

function mapWithdrawalToMovement(w: Tables<"pagarme_withdrawals">): UnifiedMovement {
  const amount = Number(w.amount) || 0;
  const fee = Number(w.fee) || 0;
  return {
    id: `wd:${w.id}`,
    source_id: w.id,
    occurred_at: w.created_at,
    kind: "withdrawal",
    direction: "out",
    amount,
    fee,
    net: Math.max(0, amount - fee),
    status: mapWithdrawalStatus(w.status),
    method: "ted",
    reference: w.external_withdrawal_id || w.id,
    order_number: null,
    customer_name: null,
    raw: w,
  };
}

export function useUnifiedFinanceMovements(filters: UnifiedMovementsFilters) {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery({
    queryKey: [
      "unified-finance-movements",
      restaurantId,
      filters.kind,
      filters.status,
      filters.dateFrom,
      filters.dateTo,
      filters.page,
      filters.pageSize,
    ],
    enabled: !!restaurantId,
    staleTime: 30_000,
    queryFn: async (): Promise<UnifiedMovementsResult> => {
      if (!restaurantId) {
        return {
          rows: [],
          total: 0,
          page: filters.page,
          pageSize: filters.pageSize,
          totals: { inflow: 0, outflow: 0, fees: 0, net: 0 },
        };
      }

      const includeTx =
        filters.kind === "all" ||
        filters.kind === "sale" ||
        filters.kind === "refund" ||
        filters.kind === "chargeback";
      const includeWithdrawals =
        filters.kind === "all" || filters.kind === "withdrawal";

      // Limitamos a janela puxada para 500 registros por fonte, mais que
      // suficiente para os últimos 90 dias da maioria dos lojistas. Acima
      // disso o usuário deve refinar a data.
      const FETCH_LIMIT = 500;

      const [txResp, wdResp] = await Promise.all([
        includeTx
          ? supabase
              .from("payment_transactions")
              .select(
                `*, order:orders!payment_transactions_order_id_fkey (
                  order_number, customer_name
                )`
              )
              .eq("restaurant_id", restaurantId)
              .gte("created_at", filters.dateFrom ?? "1970-01-01")
              .lte("created_at", filters.dateTo ?? new Date().toISOString())
              .order("created_at", { ascending: false })
              .limit(FETCH_LIMIT)
          : Promise.resolve({ data: [], error: null }),
        includeWithdrawals
          ? supabase
              .from("pagarme_withdrawals")
              .select("*")
              .eq("restaurant_id", restaurantId)
              .gte("created_at", filters.dateFrom ?? "1970-01-01")
              .lte("created_at", filters.dateTo ?? new Date().toISOString())
              .order("created_at", { ascending: false })
              .limit(FETCH_LIMIT)
          : Promise.resolve({ data: [], error: null }),
      ]);

      if (txResp.error) throw txResp.error;
      if (wdResp.error) throw wdResp.error;

      const txMovements = (txResp.data || []).map((row) =>
        mapTxToMovement(row as never)
      );
      const wdMovements = (wdResp.data || []).map((row) =>
        mapWithdrawalToMovement(row as Tables<"pagarme_withdrawals">)
      );

      let merged: UnifiedMovement[] = [...txMovements, ...wdMovements];

      // Filtro por tipo (caso o usuário queira só refunds, por exemplo)
      if (filters.kind !== "all") {
        merged = merged.filter((m) => m.kind === filters.kind);
      }
      // Filtro por status final
      if (filters.status !== "all") {
        merged = merged.filter((m) => m.status === filters.status);
      }

      merged.sort(
        (a, b) =>
          new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
      );

      const totals = merged.reduce(
        (acc, m) => {
          if (m.status === "paid") {
            if (m.direction === "in") acc.inflow += m.amount;
            else acc.outflow += m.amount;
          }
          acc.fees += m.fee;
          acc.net += m.direction === "in" ? m.net : -m.amount;
          return acc;
        },
        { inflow: 0, outflow: 0, fees: 0, net: 0 }
      );

      const total = merged.length;
      const start = (filters.page - 1) * filters.pageSize;
      const rows = merged.slice(start, start + filters.pageSize);

      return {
        rows,
        total,
        page: filters.page,
        pageSize: filters.pageSize,
        totals,
      };
    },
  });
}
