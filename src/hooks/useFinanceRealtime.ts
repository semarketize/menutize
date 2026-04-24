import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Inscreve-se em mudanças (INSERT/UPDATE/DELETE) das tabelas
 * `payment_transactions` e `pagarme_withdrawals` filtradas pelo restaurante
 * atual e invalida as queries usadas no painel Financeiro para refletir
 * webhooks do gateway em tempo real (sem refresh manual).
 *
 * Queries invalidadas:
 *  - payment-transactions (lista paginada/filtrada)
 *  - monthly-extract (extrato mensal)
 *  - pending-payment-orders (pendências)
 *  - pagarme-balance (saldo)
 *  - pagarme-withdrawals (lista de saques)
 */
export function useFinanceRealtime(restaurantId: string | null | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!restaurantId) return;

    const invalidateFinance = () => {
      queryClient.invalidateQueries({ queryKey: ["payment-transactions"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-extract", restaurantId] });
      queryClient.invalidateQueries({ queryKey: ["pending-payment-orders", restaurantId] });
      queryClient.invalidateQueries({ queryKey: ["pagarme-balance", restaurantId] });
    };

    const invalidateWithdrawals = () => {
      queryClient.invalidateQueries({ queryKey: ["pagarme-withdrawals", restaurantId] });
      // Saldo também muda ao processar saques.
      queryClient.invalidateQueries({ queryKey: ["pagarme-balance", restaurantId] });
    };

    const channel = supabase
      .channel(`finance-realtime:${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "payment_transactions",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        invalidateFinance,
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pagarme_withdrawals",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        invalidateWithdrawals,
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurantId, queryClient]);
}
