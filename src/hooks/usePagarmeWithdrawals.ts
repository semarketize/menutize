import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import type { Tables } from "@/integrations/supabase/types";

export type PagarmeWithdrawalRow = Tables<"pagarme_withdrawals">;

/**
 * Lista os saques solicitados via Pagar.me para o restaurante atual.
 * Atualizada em tempo real pelo `useFinanceRealtime` (que invalida esta query
 * quando webhooks processam mudanças em `pagarme_withdrawals`).
 */
export function usePagarmeWithdrawals(limit = 20) {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery({
    queryKey: ["pagarme-withdrawals", restaurantId, limit],
    enabled: !!restaurantId,
    staleTime: 30_000,
    queryFn: async (): Promise<PagarmeWithdrawalRow[]> => {
      const { data, error } = await supabase
        .from("pagarme_withdrawals")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as PagarmeWithdrawalRow[];
    },
  });
}