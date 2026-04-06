import { useState } from "react";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Loader2,
  UtensilsCrossed,
  Copy,
  ExternalLink,
  Users,
  Coffee,
  CheckCircle2,
  Clock,
  Receipt,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { format } from "date-fns";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function WaiterMode() {
  const { restaurant, isLoading } = useRestaurant();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);

  // Active orders with full data
  const { data: activeOrders = [] } = useQuery({
    queryKey: ["admin-waiter-active-orders", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("order_type", "dine_in")
        .in("status", ["pending", "confirmed", "preparing", "ready"])
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
    refetchInterval: 15000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <PageHeader title="Modo Garçom" />
        <EmptyState icon={<UtensilsCrossed className="h-8 w-8" />} title="Restaurante não configurado" description="Configure seu restaurante primeiro." />
      </div>
    );
  }

  const waiterLink = `${window.location.origin}/waiter/${restaurant.id}`;
  const occupiedTables = new Set(activeOrders.map((o) => o.table_number).filter(Boolean));
  const totalTables = restaurant.total_tables || 10;
  const tables = Array.from({ length: totalTables }, (_, i) => String(i + 1));

  // Get orders for selected table
  const tableOrders = activeOrders.filter((o) => o.table_number === selectedTable);
  const tableItems = tableOrders.flatMap((o) => (o.items as any[]) || []);
  const tableTotal = tableOrders.reduce((s, o) => s + Number(o.total_amount), 0);
  const tableCustomer = tableOrders.map((o) => o.customer_name).filter(Boolean).join(", ");
  const tableOpenedAt = tableOrders.length > 0 ? tableOrders[0].created_at : null;

  const STATUS_MAP: Record<string, { label: string; className: string }> = {
    pending: { label: "Pendente", className: "bg-yellow-500 text-white" },
    confirmed: { label: "Confirmado", className: "bg-blue-500 text-white" },
    preparing: { label: "Preparando", className: "bg-orange-500 text-white" },
    ready: { label: "Pronto", className: "bg-green-500 text-white" },
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(waiterLink);
    toast({ title: "Link copiado!" });
  };

  const handleCloseTable = async () => {
    if (tableOrders.length === 0) return;
    setClosing(true);
    try {
      const ids = tableOrders.map((o) => o.id);
      const { error } = await supabase
        .from("orders")
        .update({ status: "delivered" })
        .in("id", ids);
      if (error) throw error;
      toast({ title: `Mesa ${selectedTable} fechada com sucesso!` });
      queryClient.invalidateQueries({ queryKey: ["admin-waiter-active-orders"] });
      setSelectedTable(null);
    } catch (err: any) {
      toast({ title: "Erro ao fechar mesa", description: err.message, variant: "destructive" });
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Modo Garçom" icon={<UtensilsCrossed className="h-6 w-6" />} description="Gerencie o acesso dos garçons e visualize o status das mesas." />

      {/* Link do Garçom */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ExternalLink className="h-5 w-5 text-primary" />
            Link do Modo Garçom
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Compartilhe este link com seus garçons. Eles poderão acessar o modo garçom sem precisar de login no painel administrativo.
          </p>
          <div className="flex gap-2">
            <Input value={waiterLink} readOnly className="font-mono text-sm" />
            <Button onClick={handleCopyLink} variant="outline" className="shrink-0">
              <Copy className="h-4 w-4 mr-2" /> Copiar
            </Button>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <div>
              <Label className="text-muted-foreground">Código de acesso</Label>
              <p className="font-mono font-bold">{restaurant.waiter_access_code || "Não definido"}</p>
            </div>
            <div>
              <Label className="text-muted-foreground">Status</Label>
              <p>
                {restaurant.waiter_access_enabled ? (
                  <Badge className="bg-emerald-500 text-white">Ativo</Badge>
                ) : (
                  <Badge variant="secondary">Desativado</Badge>
                )}
              </p>
            </div>
          </div>
          {!restaurant.waiter_access_enabled && (
            <p className="text-sm text-amber-600">
              ⚠️ O modo garçom está desativado. Ative em Configurações → Informações para que os garçons possam acessar.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Visão Geral das Mesas */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Coffee className="h-5 w-5 text-primary" />
              Visão Geral das Mesas
            </CardTitle>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full bg-emerald-500 inline-block" /> Livre ({totalTables - occupiedTables.size})
              </span>
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full bg-amber-500 inline-block" /> Ocupada ({occupiedTables.size})
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-xs text-muted-foreground mb-3">Clique em uma mesa ocupada para ver os detalhes do pedido.</p>
          <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
            {tables.map((t) => {
              const isOccupied = occupiedTables.has(t);
              return (
                <button
                  key={t}
                  onClick={() => isOccupied && setSelectedTable(t)}
                  disabled={!isOccupied}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 p-3 transition-all ${
                    isOccupied
                      ? "border-amber-400 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-600 cursor-pointer hover:shadow-md hover:scale-105"
                      : "border-border bg-background cursor-default"
                  }`}
                >
                  <span className={`text-lg font-bold ${isOccupied ? "text-amber-700 dark:text-amber-400" : "text-foreground"}`}>
                    {t}
                  </span>
                  {isOccupied ? (
                    <Users className="h-3 w-3 text-amber-600 dark:text-amber-400 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3 text-emerald-500 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Table Detail Dialog */}
      <Dialog open={!!selectedTable} onOpenChange={(open) => !open && setSelectedTable(null)}>
        <DialogContent className="max-w-lg max-h-[85vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-primary" />
              Mesa {selectedTable}
            </DialogTitle>
          </DialogHeader>

          {tableOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">Nenhum pedido ativo nesta mesa.</p>
          ) : (
            <ScrollArea className="max-h-[55vh]">
              <div className="space-y-4">
                {/* Customer & time info */}
                <div className="flex items-center justify-between text-sm">
                  {tableCustomer && (
                    <span className="text-muted-foreground">
                      Cliente: <span className="font-medium text-foreground">{tableCustomer}</span>
                    </span>
                  )}
                  {tableOpenedAt && (
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Aberta às {format(new Date(tableOpenedAt), "HH:mm")}
                    </span>
                  )}
                </div>

                {/* Orders */}
                {tableOrders.map((order) => {
                  const items = (order.items as any[]) || [];
                  const st = STATUS_MAP[order.status] || STATUS_MAP.pending;
                  return (
                    <div key={order.id} className="rounded-lg border p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Pedido #{order.order_number}</span>
                        <div className="flex items-center gap-2">
                          <Badge className={`${st.className} text-xs`}>{st.label}</Badge>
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

                <Separator />

                <div className="flex justify-between items-center text-lg font-bold">
                  <span>Total da Mesa</span>
                  <span className="text-primary">{fmt(tableTotal)}</span>
                </div>
              </div>
            </ScrollArea>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedTable(null)}>
              Fechar
            </Button>
            {tableOrders.length > 0 && (
              <Button onClick={handleCloseTable} disabled={closing}>
                {closing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}
                Fechar Mesa
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
