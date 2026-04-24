import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Conjunto de hooks de leitura para o painel super_admin de Pagamentos.
 * Todos respeitam RLS (super_admin tem ALL nas tabelas correspondentes).
 */

const RESTAURANTS_PAGE_SIZE = 1000;

export type SuperPaymentSummary = {
  generated_at: string;
  period_days: number;
  kpis: {
    gmv: number;
    platform_fees: number;
    gateway_fees: number;
    ticket_avg: number;
    paid_count: number;
    failed_count: number;
    chargeback_amount: number;
    chargeback_rate: number;
  };
  methods: Record<string, { count: number; amount: number }>;
  top_restaurants: Array<{
    restaurant_id: string;
    name: string;
    slug: string | null;
    gmv: number;
    count: number;
  }>;
  recipients: {
    total: number;
    breakdown: Record<string, number>;
    pending_over_72h: number;
  };
  webhooks: {
    total: number;
    processed: number;
    unsigned: number;
    pending_24h: number;
    signature_invalid_rate: number;
    processed_rate: number;
  };
  withdrawals: { total: number; pending: number; failed: number; completed: number };
  alerts: Array<{ kind: string; message: string; severity: "warn" | "critical" }>;
};

async function callEdge<T>(name: string, params?: Record<string, string>): Promise<T> {
  const session = (await supabase.auth.getSession()).data.session;
  const token = session?.access_token;
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const qs = params ? `?${new URLSearchParams(params).toString()}` : "";
  const resp = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}${qs}`,
    { headers: { Authorization: `Bearer ${token ?? ""}`, apikey } },
  );
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json?.error || `Erro ${resp.status}`);
  return json as T;
}

export function useSuperPaymentsSummary(days: number = 30) {
  return useQuery({
    queryKey: ["super-payments-summary", days],
    staleTime: 60_000,
    refetchInterval: 90_000,
    queryFn: () =>
      callEdge<SuperPaymentSummary>("superadmin-payments-summary", {
        days: String(days),
      }),
  });
}

/** Lista global de restaurantes (id + name + slug) para joins client-side. */
export function useSuperRestaurantsLite() {
  return useQuery({
    queryKey: ["super-restaurants-lite"],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("id, name, slug")
        .order("name", { ascending: true })
        .limit(RESTAURANTS_PAGE_SIZE);
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperRecipients() {
  return useQuery({
    queryKey: ["super-recipients"],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurant_payment_recipients")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(RESTAURANTS_PAGE_SIZE);
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperPaymentTransactions(filters: {
  restaurantId?: string;
  status?: string;
  method?: string;
  days?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["super-payment-transactions", filters],
    staleTime: 30_000,
    queryFn: async () => {
      const since = new Date(Date.now() - (filters.days ?? 30) * 86_400_000).toISOString();
      let q = supabase
        .from("payment_transactions")
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(filters.limit ?? 500);
      if (filters.restaurantId) q = q.eq("restaurant_id", filters.restaurantId);
      if (filters.status) q = q.eq("transaction_status", filters.status as never);
      if (filters.method) q = q.eq("payment_method", filters.method as never);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperPaymentWebhooks(filters: {
  onlyPending?: boolean;
  onlyInvalidSignature?: boolean;
  hours?: number;
  limit?: number;
  restaurantId?: string;
}) {
  return useQuery({
    queryKey: ["super-payment-webhooks", filters],
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const since = new Date(Date.now() - (filters.hours ?? 168) * 3_600_000).toISOString();
      let q = supabase
        .from("payment_webhooks_log")
        .select("*")
        .eq("provider", "pagarme")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(filters.limit ?? 500);
      if (filters.onlyPending) q = q.eq("processed", false);
      if (filters.onlyInvalidSignature) q = q.eq("signature_valid", false);
      if (filters.restaurantId) q = q.eq("restaurant_id", filters.restaurantId);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperWithdrawals(filters: { days?: number; restaurantId?: string }) {
  return useQuery({
    queryKey: ["super-withdrawals", filters],
    staleTime: 30_000,
    queryFn: async () => {
      const since = new Date(Date.now() - (filters.days ?? 90) * 86_400_000).toISOString();
      let q = supabase
        .from("pagarme_withdrawals")
        .select("*")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(500);
      if (filters.restaurantId) q = q.eq("restaurant_id", filters.restaurantId);
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperChargebacks(filters: { days?: number }) {
  return useQuery({
    queryKey: ["super-chargebacks", filters],
    staleTime: 30_000,
    queryFn: async () => {
      const since = new Date(Date.now() - (filters.days ?? 90) * 86_400_000).toISOString();
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, order_number, restaurant_id, total_amount, payment_chargeback_at, payment_status, payment_method, customer_name, customer_phone",
        )
        .not("payment_chargeback_at", "is", null)
        .gte("payment_chargeback_at", since)
        .order("payment_chargeback_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data || [];
    },
  });
}

/** Busca o saldo de um restaurante específico (super_admin override). */
export async function fetchPagarmeBalanceFor(restaurantId: string) {
  return callEdge<{
    available_amount: number;
    waiting_funds_amount: number;
    transferred_amount: number;
    bank_account_masked: string | null;
    updated_at: string;
    no_recipient?: boolean;
  }>("pagarme-balance", { restaurant_id: restaurantId });
}

/** Aciona sync manual de um recebedor. */
export async function syncRecipientFor(restaurantId: string) {
  const session = (await supabase.auth.getSession()).data.session;
  const token = session?.access_token;
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const resp = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/pagarme-sync-recipient`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token ?? ""}`,
        apikey,
        "content-type": "application/json",
      },
      body: JSON.stringify({ restaurant_id: restaurantId }),
    },
  );
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json?.error || `Erro ${resp.status}`);
  return json;
}

/** Replay seletivo ou em massa. */
export async function replayWebhooks(opts: {
  logIds?: string[];
  hours?: number;
  limit?: number;
}) {
  const session = (await supabase.auth.getSession()).data.session;
  const token = session?.access_token;
  const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
  const resp = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/pagarme-replay-webhooks`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token ?? ""}`,
        apikey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        log_ids: opts.logIds,
        hours: opts.hours,
        limit: opts.limit,
      }),
    },
  );
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error(json?.error || `Erro ${resp.status}`);
  return json;
}