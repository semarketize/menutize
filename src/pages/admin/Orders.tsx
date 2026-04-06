import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useOrderNotifications } from "@/contexts/OrderNotificationContext";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Eye, Printer, ClipboardList, LayoutList, Columns3, Clock, ChevronRight } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusLabels: Record<string, string> = {
  pending: "Pendente", confirmed: "Confirmado", preparing: "Preparando",
  ready: "Pronto", delivered: "Entregue", cancelled: "Cancelado",
};
const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline", confirmed: "secondary", preparing: "default",
  ready: "default", delivered: "secondary", cancelled: "destructive",
};
const statusColors: Record<string, string> = {
  pending: "border-yellow-400 bg-yellow-50 dark:bg-yellow-950/20",
  confirmed: "border-blue-400 bg-blue-50 dark:bg-blue-950/20",
  preparing: "border-orange-400 bg-orange-50 dark:bg-orange-950/20",
  ready: "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20",
  delivered: "border-muted bg-muted/30",
  cancelled: "border-destructive/40 bg-destructive/5",
};
const statusHeaderColors: Record<string, string> = {
  pending: "bg-yellow-500",
  confirmed: "bg-blue-500",
  preparing: "bg-orange-500",
  ready: "bg-emerald-500",
  delivered: "bg-muted-foreground/50",
  cancelled: "bg-destructive/70",
};
const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa",
};
const nextStatus: Record<string, string> = {
  pending: "confirmed", confirmed: "preparing", preparing: "ready", ready: "delivered",
};

const KANBAN_COLUMNS = ["pending", "confirmed", "preparing", "ready"] as const;

function OrdersSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-32" />
      <div className="flex gap-3"><Skeleton className="h-9 w-40" /><Skeleton className="h-9 w-40" /></div>
      <Card><div className="p-4 space-y-3">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div></Card>
    </div>
  );
}

// Kanban card component
function KanbanCard({ order, onView, onAdvance, isPending }: {
  order: Order;
  onView: () => void;
  onAdvance?: () => void;
  isPending: boolean;
}) {
  const items = (order.items as any[]) || [];
  const next = nextStatus[order.status];

  return (
    <div className={`rounded-lg border-2 p-3 space-y-2 transition-all hover:shadow-md ${statusColors[order.status]}`}>
      <div className="flex items-center justify-between">
        <span className="font-bold text-sm">#{order.order_number}</span>
        <span className="text-xs text-muted-foreground flex items-center gap-1">
          <Clock className="h-3 w-3" />
          {format(new Date(order.created_at), "HH:mm")}
        </span>
      </div>

      {(order.customer_name || order.table_number) && (
        <p className="text-sm font-medium truncate">
          {order.customer_name || "—"}
          {order.table_number ? ` · Mesa ${order.table_number}` : ""}
        </p>
      )}

      <div className="space-y-0.5">
        {items.slice(0, 3).map((item: any, idx: number) => (
          <p key={idx} className="text-xs text-muted-foreground truncate">
            {item.quantity}x {item.name}
          </p>
        ))}
        {items.length > 3 && (
          <p className="text-xs text-muted-foreground">+{items.length - 3} mais...</p>
        )}
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="font-bold text-sm text-primary">{fmt(Number(order.total_amount))}</span>
        <Badge variant="outline" className="text-[10px] h-5">{orderTypeLabels[order.order_type]}</Badge>
      </div>

      <div className="flex gap-1.5 pt-1">
        <Button variant="outline" size="sm" className="flex-1 h-7 text-xs" onClick={onView}>
          <Eye className="h-3 w-3 mr-1" /> Ver
        </Button>
        {next && (
          <Button size="sm" className="flex-1 h-7 text-xs" onClick={onAdvance} disabled={isPending}>
            {statusLabels[next]} <ChevronRight className="h-3 w-3 ml-1" />
          </Button>
        )}
      </div>
    </div>
  );
}

export default function Orders() {
  const { restaurant, isLoading: loadingRestaurant } = useRestaurant();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { clearNotifications } = useOrderNotifications();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [selected, setSelected] = useState<Order | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");

  useEffect(() => { clearNotifications(); }, [clearNotifications]);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["admin-orders", restaurant?.id, statusFilter, typeFilter],
    queryFn: async () => {
      let q = supabase.from("orders").select("*")
        .eq("restaurant_id", restaurant!.id)
        .order("created_at", { ascending: false })
        .limit(100);
      if (statusFilter !== "all") q = q.eq("status", statusFilter as any);
      if (typeFilter !== "all") q = q.eq("order_type", typeFilter as any);
      const { data, error } = await q;
      if (error) throw error;
      return data as Order[];
    },
    enabled: !!restaurant,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("orders").update({ status: status as any }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-orders"] });
      toast({ title: "Status atualizado!" });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const handlePrint = (order: Order) => {
    const items = (order.items as any[]) || [];
    const w = window.open("", "_blank", "width=300,height=600");
    if (!w) return;
    w.document.write(`<html><head><title>Pedido #${order.order_number}</title>
      <style>body{font-family:monospace;font-size:12px;padding:10px}h2{text-align:center}hr{border:none;border-top:1px dashed #000}.item{display:flex;justify-content:space-between}.total{font-weight:bold;font-size:14px}</style>
      </head><body>
      <h2>Pedido #${order.order_number}</h2>
      <p>${format(new Date(order.created_at), "dd/MM/yyyy HH:mm")}</p>
      <p>Tipo: ${orderTypeLabels[order.order_type]}</p>
      ${order.customer_name ? `<p>Cliente: ${order.customer_name}</p>` : ""}
      ${order.table_number ? `<p>Mesa: ${order.table_number}</p>` : ""}
      ${order.delivery_address ? `<p>Endereço: ${order.delivery_address}</p>` : ""}
      <hr/>
      ${items.map((i: any) => `<div class="item"><span>${i.quantity}x ${i.name}</span><span>${fmt(i.price * i.quantity)}</span></div>`).join("")}
      <hr/>
      <div class="item total"><span>Total</span><span>${fmt(Number(order.total_amount))}</span></div>
      ${order.notes ? `<hr/><p>Obs: ${order.notes}</p>` : ""}
      </body></html>`);
    w.document.close();
    w.print();
  };

  if (loadingRestaurant || isLoading) return <OrdersSkeleton />;

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <PageHeader title="Pedidos" />
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Restaurante não configurado" description='Configure seu restaurante primeiro em "Configurações".' />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Pedidos" description="Gerencie os pedidos do seu restaurante">
        <div className="flex items-center border rounded-lg overflow-hidden">
          <Button
            variant={viewMode === "table" ? "default" : "ghost"}
            size="sm"
            className="rounded-none h-8 px-3"
            onClick={() => setViewMode("table")}
          >
            <LayoutList className="h-4 w-4 mr-1" /> Tabela
          </Button>
          <Button
            variant={viewMode === "kanban" ? "default" : "ghost"}
            size="sm"
            className="rounded-none h-8 px-3"
            onClick={() => setViewMode("kanban")}
          >
            <Columns3 className="h-4 w-4 mr-1" /> Kanban
          </Button>
        </div>
      </PageHeader>

      <div className="flex gap-3 flex-wrap">
        {viewMode === "table" && (
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              {Object.entries(statusLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-40"><SelectValue placeholder="Tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {Object.entries(orderTypeLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {orders.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Nenhum pedido encontrado" description="Quando seus clientes fizerem pedidos, eles aparecerão aqui." />
      ) : viewMode === "table" ? (
        /* TABLE VIEW */
        <Card>
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>#</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead className="hidden md:table-cell">Tipo</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden sm:table-cell">Data</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o, idx) => (
                  <TableRow key={o.id} className={idx % 2 === 0 ? "bg-muted/30" : ""}>
                    <TableCell className="font-medium">#{o.order_number}</TableCell>
                    <TableCell>{o.customer_name || "—"}{o.table_number ? ` (Mesa ${o.table_number})` : ""}</TableCell>
                    <TableCell className="hidden md:table-cell"><Badge variant="outline">{orderTypeLabels[o.order_type]}</Badge></TableCell>
                    <TableCell className="font-medium">{fmt(Number(o.total_amount))}</TableCell>
                    <TableCell><Badge variant={statusVariant[o.status]}>{statusLabels[o.status]}</Badge></TableCell>
                    <TableCell className="text-sm text-muted-foreground hidden sm:table-cell">{format(new Date(o.created_at), "dd/MM HH:mm", { locale: ptBR })}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => setSelected(o)}><Eye className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => handlePrint(o)}><Printer className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Card>
      ) : (
        /* KANBAN VIEW */
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {KANBAN_COLUMNS.map((status) => {
            const columnOrders = orders.filter((o) => o.status === status);
            return (
              <div key={status} className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-full ${statusHeaderColors[status]}`} />
                  <h3 className="font-semibold text-sm">{statusLabels[status]}</h3>
                  <Badge variant="secondary" className="text-xs h-5 min-w-5 justify-center">
                    {columnOrders.length}
                  </Badge>
                </div>
                <ScrollArea className="h-[calc(100vh-280px)]">
                  <div className="space-y-2 pr-2">
                    {columnOrders.length === 0 ? (
                      <div className="rounded-lg border-2 border-dashed p-6 text-center text-xs text-muted-foreground">
                        Nenhum pedido
                      </div>
                    ) : (
                      columnOrders.map((order) => (
                        <KanbanCard
                          key={order.id}
                          order={order}
                          onView={() => setSelected(order)}
                          onAdvance={nextStatus[order.status] ? () => {
                            updateStatus.mutate({ id: order.id, status: nextStatus[order.status] });
                          } : undefined}
                          isPending={updateStatus.isPending}
                        />
                      ))
                    )}
                  </div>
                </ScrollArea>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>Pedido #{selected.order_number}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Status</span><Badge variant={statusVariant[selected.status]}>{statusLabels[selected.status]}</Badge></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Tipo</span><span>{orderTypeLabels[selected.order_type]}</span></div>
                {selected.customer_name && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Cliente</span><span>{selected.customer_name}</span></div>}
                {selected.customer_phone && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Telefone</span><span>{selected.customer_phone}</span></div>}
                {selected.table_number && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Mesa</span><span>{selected.table_number}</span></div>}
                {selected.delivery_address && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Endereço</span><span className="text-right max-w-[200px]">{selected.delivery_address}</span></div>}
                <Separator />
                {((selected.items as any[]) || []).map((item: any, idx: number) => (
                  <div key={idx} className="flex justify-between text-sm"><span>{item.quantity}x {item.name}</span><span>{fmt(item.price * item.quantity)}</span></div>
                ))}
                <Separator />
                <div className="flex justify-between font-bold"><span>Total</span><span className="text-primary">{fmt(Number(selected.total_amount))}</span></div>
                {selected.notes && <><Separator /><p className="text-sm"><span className="text-muted-foreground">Obs:</span> {selected.notes}</p></>}
              </div>
              <DialogFooter className="flex-col gap-2 sm:flex-col">
                {nextStatus[selected.status] && (
                  <Button className="w-full" onClick={() => {
                    updateStatus.mutate({ id: selected.id, status: nextStatus[selected.status] });
                    setSelected({ ...selected, status: nextStatus[selected.status] as any });
                  }} disabled={updateStatus.isPending}>
                    {updateStatus.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    Avançar para: {statusLabels[nextStatus[selected.status]]}
                  </Button>
                )}
                {selected.status !== "cancelled" && selected.status !== "delivered" && (
                  <Button variant="destructive" className="w-full" onClick={() => { updateStatus.mutate({ id: selected.id, status: "cancelled" }); setSelected(null); }}>
                    Cancelar Pedido
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
