import { useEffect, useState, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, CheckCircle2, Clock, ChefHat, Package, Truck, XCircle, Star, Timer } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusConfig: Record<string, { label: string; icon: any; color: string; step: number }> = {
  pending: { label: "Pendente", icon: Clock, color: "text-muted-foreground", step: 0 },
  confirmed: { label: "Confirmado", icon: CheckCircle2, color: "text-blue-500", step: 1 },
  preparing: { label: "Preparando", icon: ChefHat, color: "text-warning", step: 2 },
  ready: { label: "Pronto", icon: Package, color: "text-primary", step: 3 },
  delivered: { label: "Entregue", icon: Truck, color: "text-success", step: 4 },
  cancelled: { label: "Cancelado", icon: XCircle, color: "text-destructive", step: -1 },
};

const steps = ["pending", "confirmed", "preparing", "ready", "delivered"];

function EstimatedTimeCard({ order, restaurant }: { order: Order; restaurant: any }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const isDelivery = order.order_type === "delivery";
  const isPickup = order.order_type === "pickup";
  const isDineIn = order.order_type === "dine_in";

  const estimatedMinMin = isDelivery
    ? (restaurant?.delivery_time_min || 30)
    : isPickup
      ? (restaurant?.pickup_time_min || 15)
      : (restaurant?.pickup_time_min || 15);

  const estimatedMinMax = isDelivery
    ? (restaurant?.delivery_time_max || 60)
    : isPickup
      ? (restaurant?.pickup_time_max || 30)
      : (restaurant?.pickup_time_max || 30);

  const orderCreated = new Date(order.created_at).getTime();
  const elapsedMs = now - orderCreated;
  const elapsedMin = Math.floor(elapsedMs / 60000);
  const elapsedSec = Math.floor((elapsedMs % 60000) / 1000);

  // Progress based on max estimate
  const progress = Math.min(100, (elapsedMin / estimatedMinMax) * 100);

  const remainingMin = Math.max(0, estimatedMinMax - elapsedMin);
  const isOverdue = elapsedMin > estimatedMinMax;

  // Don't show for delivered/cancelled
  if (order.status === "delivered" || order.status === "cancelled") return null;

  const typeLabel = isDelivery ? "entrega" : isPickup ? "retirada" : "preparo";

  return (
    <Card>
      <CardContent className="py-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Timer className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">Tempo estimado de {typeLabel}</p>
            <p className="text-lg font-bold text-primary">
              {estimatedMinMin}–{estimatedMinMax} min
            </p>
          </div>
        </div>

        <Progress value={progress} className="h-2" />

        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">
            Tempo decorrido: <span className="font-medium text-foreground">{elapsedMin}:{elapsedSec.toString().padStart(2, "0")}</span>
          </span>
          {isOverdue ? (
            <span className="font-medium text-amber-600">Atrasado</span>
          ) : (
            <span className="text-muted-foreground">
              Faltam ~<span className="font-medium text-foreground">{remainingMin} min</span>
            </span>
          )}
        </div>

        {order.status === "ready" && (
          <div className="text-center py-2 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-800">
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              🎉 Seu pedido está pronto!
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function OrderTracking() {
  const { slugOrId, orderId } = useParams<{ slugOrId: string; orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  // Fetch restaurant info for estimated times
  const { data: restaurant } = useQuery({
    queryKey: ["tracking-restaurant", order?.restaurant_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("delivery_time_min, delivery_time_max, pickup_time_min, pickup_time_max, name")
        .eq("id", order!.restaurant_id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!order?.restaurant_id,
  });

  useEffect(() => {
    if (!orderId) return;

    const fetchOrder = async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("id", orderId)
        .single();
      if (!error && data) setOrder(data);
      setLoading(false);
    };

    fetchOrder();

    const channel = supabase
      .channel(`order-${orderId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${orderId}` },
        (payload) => {
          setOrder(payload.new as Order);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [orderId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="max-w-md w-full">
          <CardContent className="py-10 text-center space-y-4">
            <p className="text-muted-foreground">Pedido não encontrado.</p>
            <Button asChild variant="outline">
              <Link to={`/menu/${slugOrId}/delivery`}>Voltar ao cardápio</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const config = statusConfig[order.status] || statusConfig.pending;
  const StatusIcon = config.icon;
  const currentStep = config.step;
  const items = (order.items as any[]) || [];

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-lg mx-auto space-y-4">
        <div className="text-center space-y-2 py-6">
          <div className={`inline-flex p-4 rounded-full bg-muted ${config.color}`}>
            <StatusIcon className="h-10 w-10" />
          </div>
          <h1 className="text-2xl font-bold">Pedido #{order.order_number}</h1>
          <Badge variant="outline" className="text-base px-4 py-1">{config.label}</Badge>
        </div>

        {/* Estimated Time */}
        {restaurant && <EstimatedTimeCard order={order} restaurant={restaurant} />}

        {/* Progress Steps */}
        {currentStep >= 0 && (
          <Card>
            <CardContent className="py-6">
              <div className="relative flex items-start justify-between">
                {/* Background line */}
                <div className="absolute top-4 left-4 right-4 h-0.5 bg-muted" />
                {/* Active progress line */}
                <div
                  className="absolute top-4 left-4 h-0.5 bg-primary transition-all duration-500"
                  style={{ width: `calc(${(currentStep / (steps.length - 1)) * 100}% - 32px + ${currentStep === steps.length - 1 ? '32px' : '0px'})` }}
                />
                {steps.map((step, idx) => {
                  const s = statusConfig[step];
                  const Icon = s.icon;
                  const active = idx <= currentStep;
                  return (
                    <div key={step} className="relative z-10 flex flex-col items-center gap-1.5 w-14">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className={`text-[10px] leading-tight text-center ${active ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{s.label}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Order Details */}
        <Card>
          <CardHeader><CardTitle className="text-base">Detalhes do Pedido</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {order.customer_name && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cliente</span>
                <span>{order.customer_name}</span>
              </div>
            )}
            {order.table_number && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Mesa</span>
                <span>{order.table_number}</span>
              </div>
            )}
            {order.delivery_address && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Endereço</span>
                <span className="text-right max-w-[200px]">{order.delivery_address}</span>
              </div>
            )}
            <Separator />
            {items.map((item: any, idx: number) => {
              const optionsTotal = (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0);
              const grouped = (item.options || []).reduce((acc: Record<string, any[]>, o: any) => {
                const key = o.groupName || "Opções";
                if (!acc[key]) acc[key] = [];
                acc[key].push(o);
                return acc;
              }, {} as Record<string, any[]>);
              return (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{item.quantity}x {item.name}</span>
                    <span className="shrink-0">{fmt((item.price + optionsTotal) * item.quantity)}</span>
                  </div>
                  {Object.entries(grouped).map(([group, opts]: [string, any[]]) => (
                    <p key={group} className="text-xs text-muted-foreground pl-4">
                      <span className="font-medium">{group}:</span>{" "}
                      {opts.map((o: any) => o.name + (o.price > 0 ? ` (+${fmt(o.price)})` : "")).join(", ")}
                    </p>
                  ))}
                  {item.notes && (
                    <p className="text-xs text-muted-foreground pl-4 italic">Obs: {item.notes}</p>
                  )}
                </div>
              );
            })}
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span className="text-primary">{fmt(Number(order.total_amount))}</span>
            </div>
            {order.notes && (
              <>
                <Separator />
                <div className="text-sm">
                  <span className="text-muted-foreground">Obs: </span>{order.notes}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <div className="text-center space-x-3">
          {order.status === "delivered" && (
            <Button asChild>
              <Link to={`/menu/${slugOrId}/pedido/${orderId}/avaliar`}>
                <Star className="h-4 w-4 mr-2" /> Avaliar pedido
              </Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={`/menu/${slugOrId}/delivery`}>Fazer novo pedido</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
