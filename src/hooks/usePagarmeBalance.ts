import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";

/**
 * Saldo do recipient na Pagar.me. Lê via edge function `pagarme-balance`,
 * que valida ownership do restaurante e chama a API oficial.
 */
export interface PagarmeBalance {
  /** Disponível para saque imediato (em reais). */
  available_amount: number;
  /** Vendas em D+1 (PIX) ou D+30 (cartão) ainda não liberadas. */
  waiting_funds_amount: number;
  /** Já transferido e em trânsito até a conta bancária. */
  transferred_amount: number;
  /** Conta bancária mascarada para exibir nos dialogs de saque. */
  bank_account_masked: string | null;
  /** Última atualização do saldo. */
  updated_at: string;
  /** True quando o restaurante ainda não tem recipient ativo. */
  noRecipient: boolean;
}

export function usePagarmeBalance() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery({
    queryKey: ["pagarme-balance", restaurantId],
    enabled: !!restaurantId,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
    queryFn: async (): Promise<PagarmeBalance> => {
      const { data, error } = await supabase.functions.invoke("pagarme-balance", {
        method: "GET",
        // GET querystring via headers do invoke não é suportado — usamos URL direta.
        body: undefined,
      } as never);
      // O wrapper acima sempre faz POST; quando precisamos de query params,
      // chamamos via fetch direto com a URL pública da function.
      if (data && !error) return normalize(data);

      // Fallback: invoca via fetch com query string.
      const projectId = (await import("@/integrations/supabase/client")).supabase;
      void projectId;
      const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/pagarme-balance?restaurant_id=${restaurantId}`;
      const sessionRes = await supabase.auth.getSession();
      const token = sessionRes.data.session?.access_token;
      const apikey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;
      const resp = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
          apikey,
        },
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json?.error || `Erro ao buscar saldo (${resp.status})`);
      return normalize(json);
    },
  });
}

function normalize(raw: Record<string, unknown>): PagarmeBalance {
  return {
    available_amount: Number(raw.available_amount) || 0,
    waiting_funds_amount: Number(raw.waiting_funds_amount) || 0,
    transferred_amount: Number(raw.transferred_amount) || 0,
    bank_account_masked: (raw.bank_account_masked as string | null) ?? null,
    updated_at: (raw.updated_at as string) || new Date().toISOString(),
    noRecipient: Boolean(raw.no_recipient),
  };
}