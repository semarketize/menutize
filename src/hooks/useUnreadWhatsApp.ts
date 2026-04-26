import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";

/**
 * Conta mensagens WhatsApp não lidas do restaurante atual.
 *
 * Critério (única fonte da verdade, idêntico ao usado no WhatsAppInbox):
 *   direction = 'inbound' AND read_at IS NULL
 *
 * `read_at` aqui representa "lida pelo admin no painel" (atualizado via
 * `mark_conversation_read` quando a conversa é aberta). Ele NÃO é alterado
 * por callbacks de status do Z-API/Meta — esses callbacks atualizam
 * `whatsapp_messages_log.read_at`, que indica leitura por parte do
 * cliente em mensagens outbound, e não devem entrar nesta contagem.
 *
 * Atualização: Realtime (postgres_changes) + reconciliação em foco da
 * janela (defesa contra perdas de evento do Realtime).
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
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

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

    const scheduleFetch = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(fetchCount, 150);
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
          scheduleFetch();
        },
      )
      .subscribe();

    const onVisible = () => {
      if (document.visibilityState === "visible") fetchCount();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", fetchCount);

    return () => {
      cancelled = true;
      if (debounceTimer) clearTimeout(debounceTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", fetchCount);
      supabase.removeChannel(channel);
    };
  }, [restaurantId]);

  return { unreadCount };
}