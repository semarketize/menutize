import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";

/**
 * Conta mensagens WhatsApp não lidas (inbound + read_at IS NULL) do restaurante
 * atual. Atualiza em tempo real via Supabase Realtime.
 */
export function useUnreadWhatsApp() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!restaurantId) {
      setUnreadCount(0);
      return;
    }

    let cancelled = false;

    const fetchCount = async () => {
      const { count, error } = await supabase
        .from("customer_messages")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("direction", "inbound")
        .is("read_at", null);

      if (!cancelled && !error) {
        setUnreadCount(count ?? 0);
      }
    };

    fetchCount();

    const channel = supabase
      .channel(`unread-whatsapp-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "customer_messages",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          fetchCount();
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [restaurantId]);

  return { unreadCount };
}