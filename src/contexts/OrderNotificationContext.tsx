import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";

interface OrderNotificationContextType {
  pendingCount: number;
  clearNotifications: () => void;
}

const OrderNotificationContext = createContext<OrderNotificationContextType>({
  pendingCount: 0,
  clearNotifications: () => {},
});

export const useOrderNotifications = () => useContext(OrderNotificationContext);

// Base64-encoded short beep sound (avoids external file dependency)
const NOTIFICATION_SOUND_URL = "data:audio/wav;base64,UklGRl9vT19teleQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YU" +
  "tvT19XQVZFZm10"; // fallback below

function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.frequency.setValueAtTime(800, ctx.currentTime);
    oscillator.type = "sine";
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.5);

    // Second beep
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.frequency.setValueAtTime(1000, ctx.currentTime + 0.15);
    osc2.type = "sine";
    gain2.gain.setValueAtTime(0.3, ctx.currentTime + 0.15);
    gain2.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.65);
    osc2.start(ctx.currentTime + 0.15);
    osc2.stop(ctx.currentTime + 0.65);
  } catch {
    // Audio not supported or blocked by browser
  }
}

export function OrderNotificationProvider({ children }: { children: ReactNode }) {
  const { restaurant } = useRestaurant();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isConnected, autoPrint, printOrder } = useThermalPrinter();
  const [pendingCount, setPendingCount] = useState(0);
  const initialLoadDone = useRef(false);

  // Fetch initial pending count
  useEffect(() => {
    if (!restaurant?.id) return;

    const fetchPending = async () => {
      const { count } = await supabase
        .from("orders")
        .select("*", { count: "exact", head: true })
        .eq("restaurant_id", restaurant.id)
        .eq("status", "pending");
      setPendingCount(count || 0);
      initialLoadDone.current = true;
    };

    fetchPending();
  }, [restaurant?.id]);

  // Subscribe to realtime changes
  useEffect(() => {
    if (!restaurant?.id) return;

    const channel = supabase
      .channel(`orders-${restaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        (payload) => {
          if (initialLoadDone.current) {
            const newOrder = payload.new as any;
            if (newOrder.status === "pending") {
              setPendingCount((prev) => prev + 1);
              playNotificationSound();
              toast({
                title: "🔔 Novo pedido!",
                description: `Pedido #${newOrder.order_number} recebido`,
              });

              // Auto-print if thermal printer connected and enabled
              if (isConnected && autoPrint) {
                // Fetch full order to print
                supabase
                  .from("orders")
                  .select("*")
                  .eq("id", newOrder.id)
                  .single()
                  .then(({ data }) => {
                    if (data) {
                      printOrder(data as any, restaurant?.name).catch(() => {});
                    }
                  });
              }
            }
          }
          queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        (payload) => {
          const updated = payload.new as any;
          const old = payload.old as any;

          // If status changed FROM pending, decrement count
          if (old.status === "pending" && updated.status !== "pending") {
            setPendingCount((prev) => Math.max(0, prev - 1));
          }
          // If status changed TO pending (unlikely but safe)
          if (old.status !== "pending" && updated.status === "pending") {
            setPendingCount((prev) => prev + 1);
          }

          // Detect payment confirmed via webhook (e.g. PIX paid)
          if (old.payment_status !== "paid" && updated.payment_status === "paid") {
            playNotificationSound();
            toast({
              title: "💰 Pagamento confirmado!",
              description: `Pedido #${updated.order_number} foi pago`,
            });
          }

          queryClient.invalidateQueries({ queryKey: ["admin-orders"] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id, queryClient, toast, isConnected, autoPrint, printOrder]);

  const clearNotifications = useCallback(() => {
    setPendingCount(0);
  }, []);

  return (
    <OrderNotificationContext.Provider value={{ pendingCount, clearNotifications }}>
      {children}
    </OrderNotificationContext.Provider>
  );
}
