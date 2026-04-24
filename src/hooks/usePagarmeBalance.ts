import { useQuery } from "@tanstack/react-query";
import { useRestaurant } from "@/hooks/useRestaurant";

/**
 * Saldo do recipient na Pagar.me.
 *
 * IMPORTANTE: a edge function `pagarme-balance` ainda não foi criada (fase 2
 * deste plano). Por enquanto este hook retorna um mock estável marcado com
 * `isMock: true` para que a UI possa exibir um aviso. Assim que a edge function
 * existir, basta substituir o `queryFn` por uma chamada real:
 *
 *   const { data, error } = await supabase.functions.invoke("pagarme-balance");
 *   if (error) throw error;
 *   return { ...data, isMock: false };
 */
export interface PagarmeBalance {
  /** Disponível para saque imediato (centavos -> reais). */
  available_amount: number;
  /** Vendas em D+1 (PIX) ou D+30 (cartão) ainda não liberadas. */
  waiting_funds_amount: number;
  /** Já transferido e em trânsito até a conta bancária. */
  transferred_amount: number;
  /** Última atualização do saldo. */
  updated_at: string;
  /** Indica que os dados são placeholder até a integração real entrar no ar. */
  isMock: boolean;
}

const MOCK_BALANCE: Omit<PagarmeBalance, "updated_at" | "isMock"> = {
  available_amount: 0,
  waiting_funds_amount: 0,
  transferred_amount: 0,
};

export function usePagarmeBalance() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery({
    queryKey: ["pagarme-balance", restaurantId],
    enabled: !!restaurantId,
    staleTime: 60_000,
    refetchInterval: 60_000,
    queryFn: async (): Promise<PagarmeBalance> => {
      // TODO (fase 2): trocar por chamada real à edge function pagarme-balance.
      return {
        ...MOCK_BALANCE,
        updated_at: new Date().toISOString(),
        isMock: true,
      };
    },
  });
}