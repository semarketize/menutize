import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Clock, Receipt, CheckCircle2, Loader2, Plus } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { format } from "date-fns";
import { sanitizeWaiterOrderPayload } from "@/lib/waiter-guards";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: "Pendente", color: "bg-yellow-500" },
  confirmed: { label: "Confirmado", color: "bg-blue-500" },
  preparing: { label: "Preparando", color: "bg-orange-500" },
  ready: { label: "Pronto", color: "bg-green-500" },
};

interface TableAccountProps {
  restaurantId: string;
  tableNumber: string;
  onAddMore: () => void;
  onTableClosed: () => void;
}

export function TableAccount({ restaurantId, tableNumber, onAddMore, onTableClosed }: TableAccountProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [closing, setClosing] = useState(false);

  const { data: orders = [], refetch } = useQuery({
    queryKey: ["waiter-table-orders", restaurantId, tableNumber],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .eq("table_number", tableNumber)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"])
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    refetchInterval: 10000,
  });

  const grandTotal = orders.reduce((s, o) => s + Number(o.total_amount), 0);
  const customerNames = [...new Set(orders.map(o => o.customer_name).filter(Boolean))];

  const handleCloseTable = async () => {
    if (orders.length === 0) return;
    setClosing(true);
    try {
      const ids = orders.map((o) => o.id);
      // Fechamento de mesa pelo garçom apenas marca como entregue —
      // a cobrança é feita no caixa (em dinheiro/maquininha local).
      // NÃO mexemos em campos de pagamento online (status, gateway, paid_at,
      // etc.). O sanitize é uma rede de segurança: se algum dia o objeto
      // ganhar campos a mais, eles serão removidos antes do update.
      const updatePayload = sanitizeWaiterOrderPayload({ status: "delivered" as const });
      const { error } = await supabase
        .from("orders")
        .update(updatePayload)
        .in("id", ids);
      if (error) throw error;
      toast({ title: `Mesa ${tableNumber} fechada com sucesso!` });
      // Invalidate all related queries so table shows as free
      queryClient.invalidateQueries({ queryKey: ["waiter-active-orders"] });
      queryClient.invalidateQueries({ queryKey: ["waiter-table-orders"] });
      queryClient.invalidateQueries({ queryKey: ["waiter-table-occupied"] });
      queryClient.invalidateQueries({ queryKey: ["admin-waiter-active-orders"] });
      refetch();
      onTableClosed();
    } catch (err: any) {
      toast({ title: "Erro ao fechar mesa", description: err.message, variant: "destructive" });
    } finally {
      setClosing(false);
    }
  };

  if (orders.length === 0) return null;

  return (
    <Card className="border-amber-200 dark:border-amber-800">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Receipt className="h-5 w-5 text-amber-600" />
            Conta da Mesa {tableNumber}
          </CardTitle>
          <Badge variant="outline" className="text-xs">
            {orders.length} {orders.length === 1 ? "pedido" : "pedidos"}
          </Badge>
        </div>
        {customerNames.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Cliente{customerNames.length > 1 ? "s" : ""}: {customerNames.join(", ")}
          </p>
        )}
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        <ScrollArea className="max-h-[40vh]">
          <div className="space-y-3">
            {orders.map((order) => {
              const items = (order.items as any[]) || [];
              const st = STATUS_MAP[order.status] || STATUS_MAP.pending;
              return (
                <div key={order.id} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Pedido #{order.order_number}</span>
                    <div className="flex items-center gap-2">
                      <Badge className={`${st.color} text-white text-xs`}>{st.label}</Badge>
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {format(new Date(order.created_at), "HH:mm")}
                      </span>
                    </div>
                  </div>
                  {items.map((item: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-sm">
                      <span>
                        {item.quantity}x {item.name}
                        {item.options?.length > 0 && (
                          <span className="text-xs text-muted-foreground ml-1">
                            ({item.options.map((o: any) => o.name).join(", ")})
                          </span>
                        )}
                      </span>
                      <span className="text-muted-foreground">
                        {fmt((item.price + (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0)) * item.quantity)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between text-sm font-medium pt-1 border-t">
                    <span>Subtotal</span>
                    <span>{fmt(Number(order.total_amount))}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <Separator />

        <div className="flex justify-between items-center text-lg font-bold">
          <span>Total da Mesa</span>
          <span className="text-primary">{fmt(grandTotal)}</span>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onAddMore}>
            <Plus className="h-4 w-4 mr-2" /> Adicionar itens
          </Button>
          <Button variant="default" className="flex-1" onClick={handleCloseTable} disabled={closing}>
            {closing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
            Fechar mesa
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
