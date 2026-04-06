import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, Clock, ChefHat, Package, Truck, XCircle, Star } from "lucide-react";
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

export default function OrderTracking() {
  const { restaurantId, orderId } = useParams<{ restaurantId: string; orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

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
              <Link to={`/menu/${restaurantId}/delivery`}>Voltar ao cardápio</Link>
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

        {/* Progress Steps */}
        {currentStep >= 0 && (
          <Card>
            <CardContent className="py-6">
              <div className="flex items-center justify-between">
                {steps.map((step, idx) => {
                  const s = statusConfig[step];
                  const Icon = s.icon;
                  const active = idx <= currentStep;
                  return (
                    <div key={step} className="flex flex-col items-center gap-1 flex-1">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center ${active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className={`text-xs ${active ? "font-medium" : "text-muted-foreground"}`}>{s.label}</span>
                      {idx < steps.length - 1 && (
                        <div className={`absolute h-0.5 w-full ${active ? "bg-primary" : "bg-muted"}`} style={{ display: "none" }} />
                      )}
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
            {items.map((item: any, idx: number) => (
              <div key={idx} className="flex justify-between text-sm">
                <span>{item.quantity}x {item.name}
                  {item.options?.length > 0 && (
                    <span className="text-muted-foreground"> ({item.options.map((o: any) => o.name).join(", ")})</span>
                  )}
                </span>
                <span>{fmt((item.price + (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0)) * item.quantity)}</span>
              </div>
            ))}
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
              <Link to={`/menu/${restaurantId}/pedido/${orderId}/avaliar`}>
                <Star className="h-4 w-4 mr-2" /> Avaliar pedido
              </Link>
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to={`/menu/${restaurantId}/delivery`}>Fazer novo pedido</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
