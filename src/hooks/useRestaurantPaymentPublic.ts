import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type RestaurantPaymentPublic = Database["public"]["Views"]["restaurant_payment_public"]["Row"];

export function isPagarmePaymentApproved(settings: RestaurantPaymentPublic | null | undefined) {
  return Boolean(
    settings &&
      settings.provider === "pagarme" &&
      settings.onboarding_status === "approved" &&
      settings.payment_online_enabled,
  );
}

export function useRestaurantPaymentPublic(restaurantId?: string) {
  return useQuery({
    queryKey: ["restaurant-payment-public", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurant_payment_public")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .maybeSingle();

      if (error && error.code !== "PGRST116") throw error;
      return (data ?? null) as RestaurantPaymentPublic | null;
    },
    staleTime: 60_000,
  });
}

export type { RestaurantPaymentPublic };