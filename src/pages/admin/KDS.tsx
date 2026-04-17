import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ChevronRight, Clock, ChefHat, CheckCircle2, AlertTriangle, Volume2, VolumeX, Maximize } from "lucide-react";
import { format } from "date-fns";
import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const COLUMNS = [
  { status: "pending", label: "Pendente", icon: Clock, color: "bg-yellow-500", textColor: "text-yellow-700 dark:text-yellow-400" },
  { status: "confirmed", label: "Confirmado", icon: Clock, color: "bg-blue-500", textColor: "text-blue-700 dark:text-blue-400" },
  { status: "preparing", label: "Preparando", icon: ChefHat, color: "bg-orange-500", textColor: "text-orange-700 dark:text-orange-400" },
  { status: "ready", label: "Pronto", icon: CheckCircle2, color: "bg-emerald-500", textColor: "text-emerald-700 dark:text-emerald-400" },
] as const;

const nextStatus: Record<string, string> = {
  pending: "confirmed",
  confirmed: "preparing",
  preparing: "ready",
  ready: "out_for_delivery",
  out_for_delivery: "delivered",
};

const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa", counter: "Balcão",
};

function getElapsedMinutes(dateStr: string): number {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
}

function formatElapsed(mins: number): string {
  if (mins < 1) return "agora";
  if (mins < 60) return `${mins}min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${m}` : `${h}h`;
}

const NOTIFICATION_SOUND = "data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVggoejjVxBJkBtiJ2ceFg4Ok1mfZSMdFg2N0hhc4qIdmBCN0VWaXuHhHdmTz9IVGZzgIJ6cmJTR0hRXmt2eXlyaWJaU0xMUFdcYWVlY2FdWllWVFNTVFVXWVpbW1taWVhXV1dXWFhZWVpZWVlZWFhYWA==";

export default function KDS() {
  const { restaurant } = useRestaurant();
  const { user, session, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [now, setNow] = useState(Date.now());

  const isAuthReady = !!user && !!session && !authLoading;

  // Update timer every 30s
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(interval);
  }, []);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["kds-orders", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .in("status", ["pending", "confirmed", "preparing", "ready"])
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as Order[];
    },
    enabled: !!restaurant?.id && isAuthReady,
    refetchInterval: 15000,
  });

  // Keep latest soundEnabled in a ref so the realtime channel
  // does NOT resubscribe every time the user toggles the sound.
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => { soundEnabledRef.current = soundEnabled; }, [soundEnabled]);

  // Realtime subscription — single channel for the lifetime of the restaurant.
  useEffect(() => {
    if (!restaurant?.id) return;
    const channel = supabase
      .channel(`kds-${restaurant.id}`)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "orders",
        filter: `restaurant_id=eq.${restaurant.id}`,
      }, (payload) => {
        qc.invalidateQueries({ queryKey: ["kds-orders"] });
        if (payload.eventType === "INSERT" && soundEnabledRef.current) {
          const audio = new Audio(NOTIFICATION_SOUND);
          audio.play().catch(() => {});
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [restaurant?.id, qc]);

  const advanceStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("orders")
        .update({ status: status as any })
        .eq("id", id)
        .eq("restaurant_id", restaurant!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kds-orders"] });
    },
    onError: (e) => {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    },
  });

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="p-4 grid grid-cols-4 gap-4 h-[calc(100vh-3.5rem)]">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-full" />)}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b bg-card shrink-0">
        <div className="flex items-center gap-2">
          <ChefHat className="h-5 w-5 text-primary" />
          <h1 className="text-lg font-bold">Cozinha (KDS)</h1>
          <Badge variant="secondary" className="text-xs">{orders.length} pedidos</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setSoundEnabled(!soundEnabled)}>
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={toggleFullscreen}>
            <Maximize className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* KDS Grid */}
      <div className="flex-1 grid grid-cols-4 gap-0 min-h-0 overflow-hidden">
        {COLUMNS.map((col) => {
          const colOrders = orders.filter((o) => o.status === col.status);
          const Icon = col.icon;
          return (
            <div key={col.status} className="flex flex-col border-r last:border-r-0 min-h-0">
              {/* Column header */}
              <div className={`${col.color} px-3 py-2 flex items-center justify-between shrink-0`}>
                <div className="flex items-center gap-2 text-white">
                  <Icon className="h-4 w-4" />
                  <span className="font-bold text-sm">{col.label}</span>
                </div>
                <Badge className="bg-white/20 text-white border-0 text-xs">{colOrders.length}</Badge>
              </div>

              {/* Cards */}
              <ScrollArea className="flex-1 bg-muted/30">
                <div className="p-2 space-y-2">
                  {colOrders.map((order) => {
                    const items = (order.items as any[]) || [];
                    const elapsed = getElapsedMinutes(order.created_at);
                    const isUrgent = (col.status === "pending" && elapsed >= 10) || (col.status === "preparing" && elapsed >= 30);
                    const next = nextStatus[order.status];

                    return (
                      <Card
                        key={order.id}
                        className={`p-3 space-y-2 transition-all ${isUrgent ? "border-destructive ring-2 ring-destructive/20 animate-pulse" : ""}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-lg">#{order.order_number}</span>
                          <span className={`text-xs flex items-center gap-1 font-medium ${isUrgent ? "text-destructive" : col.textColor}`}>
                            {isUrgent && <AlertTriangle className="h-3 w-3" />}
                            <Clock className="h-3 w-3" />
                            {formatElapsed(elapsed)}
                          </span>
                        </div>

                        {(order.customer_name || order.table_number) && (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium truncate">{order.customer_name || "—"}</span>
                            {order.table_number && <Badge variant="outline" className="text-[10px]">Mesa {order.table_number}</Badge>}
                          </div>
                        )}

                        <Badge variant="secondary" className="text-[10px]">{orderTypeLabels[order.order_type]}</Badge>

                        {/* Scheduled badge */}
                        {(order as any).scheduled_date && (
                          <Badge variant="outline" className="text-[10px] border-primary/30 text-primary">
                            📅 {(order as any).scheduled_date} {(order as any).scheduled_time || ""}
                          </Badge>
                        )}

                        <div className="border-t pt-2 space-y-1">
                          {items.map((item: any, idx: number) => (
                            <div key={idx} className="text-sm">
                              <span className="font-bold">{item.quantity}x</span>{" "}
                              <span>{item.name}</span>
                              {item.options && item.options.length > 0 && (
                                <p className="text-xs text-muted-foreground pl-4">
                                  {item.options.map((o: any) => o.name || o).join(", ")}
                                </p>
                              )}
                              {item.notes && (
                                <p className="text-xs text-amber-600 pl-4 font-medium">⚠ {item.notes}</p>
                              )}
                            </div>
                          ))}
                        </div>

                        {order.notes && (
                          <p className="text-xs bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 p-2 rounded font-medium">
                            📝 {order.notes}
                          </p>
                        )}

                        {next && (
                          <Button
                            size="sm"
                            className="w-full"
                            disabled={advanceStatus.isPending}
                            onClick={() => advanceStatus.mutate({ id: order.id, status: next })}
                          >
                            {next === "confirmed" && "Confirmar"}
                            {next === "preparing" && "Preparar"}
                            {next === "ready" && "Pronto!"}
                            {next === "out_for_delivery" && "Saiu p/ Entrega"}
                            {next === "delivered" && "Entregar"}
                            <ChevronRight className="h-4 w-4 ml-1" />
                          </Button>
                        )}
                      </Card>
                    );
                  })}
                  {colOrders.length === 0 && (
                    <p className="text-center text-sm text-muted-foreground py-8">Nenhum pedido</p>
                  )}
                </div>
              </ScrollArea>
            </div>
          );
        })}
      </div>
    </div>
  );
}
