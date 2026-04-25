import { useState } from "react";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Loader2,
  UtensilsCrossed,
  Copy,
  ExternalLink,
  Users,
  Coffee,
  CheckCircle2,
  Clock,
  ShieldCheck,
  History,
  CalendarIcon,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TableDetailPanel } from "@/components/admin/TableDetailPanel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { format, startOfDay, endOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusLabels: Record<string, string> = {
  pending: "Pendente", confirmed: "Confirmado", preparing: "Preparando",
  ready: "Pronto", delivered: "Entregue", cancelled: "Cancelado",
};

export default function WaiterMode() {
  const { restaurant, isLoading } = useRestaurant();
  const { toast } = useToast();
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const [historyDate, setHistoryDate] = useState<Date>(new Date());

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

  // Closed tables history
  const { data: closedOrders = [], isLoading: loadingHistory } = useQuery({
    queryKey: ["admin-waiter-closed-orders", restaurant?.id, historyDate.toDateString()],
    queryFn: async () => {
      const dayStart = startOfDay(historyDate).toISOString();
      const dayEnd = endOfDay(historyDate).toISOString();
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("order_type", "dine_in")
        .in("status", ["delivered", "cancelled"])
        .gte("created_at", dayStart)
        .lte("created_at", dayEnd)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
    staleTime: 1000 * 60,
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

  const waiterLink = `${window.location.origin}/waiter/${restaurant.slug}`;
  const totalTables = restaurant.total_tables || 10;
  const tables = Array.from({ length: totalTables }, (_, i) => String(i + 1));

  // Group orders by table
  const ordersByTable: Record<string, any[]> = {};
  for (const o of activeOrders) {
    if (o.table_number) {
      if (!ordersByTable[o.table_number]) ordersByTable[o.table_number] = [];
      ordersByTable[o.table_number].push(o);
    }
  }

  const occupiedTables = new Set(Object.keys(ordersByTable));

  const handleCopyLink = () => {
    navigator.clipboard.writeText(waiterLink);
    toast({ title: "Link copiado!" });
  };

  const getTableSummary = (tableNum: string) => {
    const orders = ordersByTable[tableNum] || [];
    const total = orders.reduce((s, o) => s + Number(o.total_amount), 0);
    const itemCount = orders.reduce((s, o) => s + ((o.items as any[]) || []).length, 0);
    const hasReady = orders.some((o) => o.status === "ready");
    const openedAt = orders[0]?.created_at;
    const elapsed = openedAt ? Math.floor((Date.now() - new Date(openedAt).getTime()) / 60000) : 0;
    return { total, itemCount, hasReady, elapsed };
  };

  const tableOrders = selectedTable ? (ordersByTable[selectedTable] || []) : [];

  // Group closed orders by table for summary
  const closedByTable: Record<string, { count: number; total: number; lastTime: string }> = {};
  for (const o of closedOrders) {
    const t = o.table_number || "?";
    if (!closedByTable[t]) closedByTable[t] = { count: 0, total: 0, lastTime: o.updated_at };
    closedByTable[t].count++;
    closedByTable[t].total += Number(o.total_amount);
  }

  const historyTotal = closedOrders.reduce((s, o) => s + Number(o.total_amount), 0);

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
          <div className="flex items-start gap-2 p-3 rounded-lg bg-muted/50 border">
            <ShieldCheck className="h-5 w-5 text-emerald-600 mt-0.5 shrink-0" />
            <div className="text-sm text-muted-foreground space-y-1">
              <p>
                O garçom só tem acesso para <strong>fazer pedidos</strong> e <strong>gerenciar mesas</strong>. Ele não acessa dados administrativos como vendas, relatórios ou configurações.
              </p>
              <p className="text-xs">
                Pedidos abertos pelo garçom são <strong>presenciais</strong>: a cobrança acontece no caixa
                (sem PIX/cartão online) e <strong>nenhuma mensagem de WhatsApp</strong> é enviada
                automaticamente ao cliente.
              </p>
            </div>
          </div>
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
          <p className="text-xs text-muted-foreground mb-3">Clique em uma mesa para ver detalhes.</p>
          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-3">
            {tables.map((t) => {
              const isOccupied = occupiedTables.has(t);
              const summary = isOccupied ? getTableSummary(t) : null;

              return (
                <button
                  key={t}
                  onClick={() => setSelectedTable(t)}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 p-3 transition-all cursor-pointer hover:shadow-md hover:scale-105 ${
                    isOccupied
                      ? summary?.hasReady
                        ? "border-green-400 bg-green-50 dark:bg-green-950/30 dark:border-green-600 ring-2 ring-green-300 animate-pulse"
                        : "border-amber-400 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-600"
                      : "border-border bg-background hover:border-primary/30"
                  }`}
                >
                  <span className={`text-lg font-bold ${
                    isOccupied
                      ? summary?.hasReady
                        ? "text-green-700 dark:text-green-400"
                        : "text-amber-700 dark:text-amber-400"
                      : "text-foreground"
                  }`}>
                    {t}
                  </span>

                  {isOccupied && summary ? (
                    <div className="flex flex-col items-center mt-1 gap-0.5">
                      <Users className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {summary.itemCount} {summary.itemCount === 1 ? "item" : "itens"}
                      </span>
                      <span className="text-[10px] font-bold text-foreground">
                        {fmt(summary.total)}
                      </span>
                      <span className="text-[9px] text-muted-foreground flex items-center gap-0.5">
                        <Clock className="h-2.5 w-2.5" />
                        {summary.elapsed}min
                      </span>
                    </div>
                  ) : (
                    <CheckCircle2 className="h-3 w-3 text-emerald-500 mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Histórico de Mesas Fechadas */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Histórico de Mesas Fechadas
            </CardTitle>
            <div className="flex items-center gap-3">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("gap-2 text-xs h-8", !historyDate && "text-muted-foreground")}>
                    <CalendarIcon className="h-3.5 w-3.5" />
                    {format(historyDate, "dd/MM/yyyy", { locale: ptBR })}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="end">
                  <Calendar
                    mode="single"
                    selected={historyDate}
                    onSelect={(d) => d && setHistoryDate(d)}
                    disabled={(d) => d > new Date()}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              {closedOrders.length > 0 && (
                <Badge variant="secondary" className="text-xs">
                  {closedOrders.length} pedidos • {fmt(historyTotal)}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadingHistory ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : closedOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Nenhuma mesa fechada neste dia.</p>
          ) : (
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-xs">Mesa</TableHead>
                    <TableHead className="text-xs">Cliente</TableHead>
                    <TableHead className="text-xs">Itens</TableHead>
                    <TableHead className="text-xs">Total</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs">Fechada em</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {closedOrders.map((order) => {
                    const items = Array.isArray(order.items) ? order.items : [];
                    return (
                      <TableRow key={order.id} className="text-sm">
                        <TableCell className="font-medium">Mesa {order.table_number || "?"}</TableCell>
                        <TableCell>{order.customer_name || "—"}</TableCell>
                        <TableCell className="text-muted-foreground">{items.length} {items.length === 1 ? "item" : "itens"}</TableCell>
                        <TableCell className="font-medium">{fmt(Number(order.total_amount))}</TableCell>
                        <TableCell>
                          <Badge variant={order.status === "delivered" ? "default" : "destructive"} className="text-[10px]">
                            {statusLabels[order.status] || order.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs">
                          {format(new Date(order.updated_at), "HH:mm", { locale: ptBR })}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Table Detail Dialog */}
      <TableDetailPanel
        open={!!selectedTable}
        onOpenChange={(open) => !open && setSelectedTable(null)}
        tableNumber={selectedTable}
        orders={tableOrders}
        restaurantId={restaurant.id}
        restaurantName={restaurant.name}
      />
    </div>
  );
}
