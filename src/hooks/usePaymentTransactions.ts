import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import type { Tables } from "@/integrations/supabase/types";

export type TransactionStatusFilter =
  | "all"
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "chargeback"
  | "cancelled";

export type TransactionMethodFilter = "all" | "pix" | "credit_card" | "debit_card";

export interface TransactionsFilters {
  status: TransactionStatusFilter;
  method: TransactionMethodFilter;
  /** ISO date string (inclusive). */
  dateFrom?: string;
  /** ISO date string (inclusive). */
  dateTo?: string;
  /** 1-based page number. */
  page?: number;
  pageSize?: number;
}

export type PaymentTransactionRow = Tables<"payment_transactions"> & {
  order: Pick<
    Tables<"orders">,
    | "id"
    | "order_number"
    | "customer_name"
    | "customer_phone"
    | "total_amount"
    | "payment_status"
    | "payment_method"
    | "payment_gateway_provider"
    | "status"
    | "created_at"
    | "paid_at"
  > | null;
};

export interface TransactionsResult {
  rows: PaymentTransactionRow[];
  total: number;
  page: number;
  pageSize: number;
  totals: {
    gross: number;
    gatewayFee: number;
    platformFee: number;
    net: number;
    refunded: number;
  };
}

const DEFAULT_PAGE_SIZE = 25;

export function usePaymentTransactions(filters: TransactionsFilters) {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.max(1, Math.min(100, filters.pageSize ?? DEFAULT_PAGE_SIZE));

  return useQuery({
    queryKey: [
      "payment-transactions",
      restaurantId,
      filters.status,
      filters.method,
      filters.dateFrom,
      filters.dateTo,
      page,
      pageSize,
    ],
    enabled: !!restaurantId,
    staleTime: 30_000,
    queryFn: async (): Promise<TransactionsResult> => {
      if (!restaurantId) {
        return {
          rows: [],
          total: 0,
          page,
          pageSize,
          totals: { gross: 0, gatewayFee: 0, platformFee: 0, net: 0, refunded: 0 },
        };
      }

      let query = supabase
        .from("payment_transactions")
        .select(
          `*, order:orders!payment_transactions_order_id_fkey (
            id, order_number, customer_name, customer_phone, total_amount,
            payment_status, payment_method, payment_gateway_provider, status,
            created_at, paid_at
          )`,
          { count: "exact" }
        )
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false });

      if (filters.status !== "all") {
        query = query.eq("transaction_status", filters.status);
      }
      if (filters.method !== "all") {
        query = query.eq("payment_method", filters.method);
      }
      if (filters.dateFrom) {
        query = query.gte("created_at", filters.dateFrom);
      }
      if (filters.dateTo) {
        query = query.lte("created_at", filters.dateTo);
      }

      const from = (page - 1) * pageSize;
      const to = from + pageSize - 1;
      query = query.range(from, to);

      const { data, error, count } = await query;
      if (error) throw error;

      const rows = (data || []) as unknown as PaymentTransactionRow[];

      // Totais agregados sobre a página atual (visão rápida — para totais
      // do período inteiro o ideal é uma RPC dedicada na fase 2).
      const totals = rows.reduce(
        (acc, r) => {
          acc.gross += Number(r.amount_gross) || 0;
          acc.gatewayFee += Number(r.gateway_fee_amount) || 0;
          acc.platformFee += Number(r.platform_fee_amount) || 0;
          acc.net += Number(r.amount_net) || 0;
          if (r.transaction_status === "refunded") {
            acc.refunded += Number(r.amount_gross) || 0;
          }
          return acc;
        },
        { gross: 0, gatewayFee: 0, platformFee: 0, net: 0, refunded: 0 }
      );

      return { rows, total: count || 0, page, pageSize, totals };
    },
  });
}

/**
 * Lista pedidos com pagamento online travado (aguardando, falhado, expirado,
 * chargeback). Usado pela aba de "Pendências".
 */
export function usePendingPaymentOrders() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery({
    queryKey: ["pending-payment-orders", restaurantId],
    enabled: !!restaurantId,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select(
          `id, order_number, customer_name, customer_phone, total_amount,
           payment_status, payment_method, payment_gateway_provider,
           payment_failed_at, payment_expires_at, payment_chargeback_at,
           payment_details, status, created_at`
        )
        .eq("restaurant_id", restaurantId)
        .not("payment_gateway_provider", "is", null)
        .in("payment_status", ["awaiting_payment", "failed", "expired"])
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data || [];
    },
  });
}

export interface MonthlyExtractRow {
  month: string; // YYYY-MM
  gross: number;
  gatewayFee: number;
  platformFee: number;
  refunded: number;
  net: number;
}

export function useMonthlyExtract(monthsBack = 6) {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery({
    queryKey: ["monthly-extract", restaurantId, monthsBack],
    enabled: !!restaurantId,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<MonthlyExtractRow[]> => {
      if (!restaurantId) return [];

      const since = new Date();
      since.setMonth(since.getMonth() - (monthsBack - 1));
      since.setDate(1);
      since.setHours(0, 0, 0, 0);

      const { data, error } = await supabase
        .from("payment_transactions")
        .select("created_at, amount_gross, gateway_fee_amount, platform_fee_amount, amount_net, transaction_status")
        .eq("restaurant_id", restaurantId)
        .gte("created_at", since.toISOString())
        .in("transaction_status", ["paid", "refunded", "chargeback"]);

      if (error) throw error;

      const grouped = new Map<string, MonthlyExtractRow>();
      for (const r of data || []) {
        const d = new Date(r.created_at);
        const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (!grouped.has(month)) {
          grouped.set(month, {
            month,
            gross: 0,
            gatewayFee: 0,
            platformFee: 0,
            refunded: 0,
            net: 0,
          });
        }
        const row = grouped.get(month)!;
        const isRefund = r.transaction_status === "refunded" || r.transaction_status === "chargeback";
        if (isRefund) {
          row.refunded += Number(r.amount_gross) || 0;
          row.net -= Number(r.amount_gross) || 0;
        } else {
          row.gross += Number(r.amount_gross) || 0;
          row.gatewayFee += Number(r.gateway_fee_amount) || 0;
          row.platformFee += Number(r.platform_fee_amount) || 0;
          row.net += Number(r.amount_net) || 0;
        }
      }

      return Array.from(grouped.values()).sort((a, b) => b.month.localeCompare(a.month));
    },
  });
}