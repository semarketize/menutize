import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Phone, Download, Star, Package, DollarSign, MessageSquare } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { useDriverOrders, useDriverLifetimeStats, type DriverOrderFilter } from "@/hooks/useDriverOrders";
import type { StatsPeriod } from "@/hooks/useDriverStats";

type Driver = {
  id: string;
  name: string;
  phone: string | null;
  vehicle_type: string | null;
  is_active: boolean;
};

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  preparing: "Preparando",
  ready: "Pronto",
  out_for_delivery: "Em rota",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  delivered: "default",
  out_for_delivery: "secondary",
  cancelled: "destructive",
};

const periodLabels: Record<StatsPeriod, string> = {
  today: "Hoje",
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  month: "Este mês",
  all: "Tudo",
};

interface Props {
  driver: Driver | null;
  restaurantId: string | undefined;
  open: boolean;
  onClose: () => void;
}

function exportDriverOrdersCSV(driverName: string, orders: any[]) {
  const headers = ["Pedido", "Data", "Hora", "Cliente", "Telefone", "Bairro", "Valor Pedido", "Taxa Entrega", "Status"];
  const rows = orders.map((o) => [
    `#${o.order_number}`,
    format(new Date(o.created_at), "dd/MM/yyyy"),
    format(new Date(o.created_at), "HH:mm"),
    o.customer_name || "",
    o.customer_phone || "",
    o.delivery_neighborhood || "",
    Number(o.total_amount).toFixed(2).replace(".", ","),
    Number(o.delivery_fee || 0).toFixed(2).replace(".", ","),
    statusLabels[o.status] || o.status,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `entregas_${driverName.replace(/\s+/g, "_")}_${format(new Date(), "yyyy-MM-dd")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function DriverDetailSheet({ driver, restaurantId, open, onClose }: Props) {
  const [period, setPeriod] = useState<StatsPeriod>("30d");
  const [statusFilter, setStatusFilter] = useState<NonNullable<DriverOrderFilter["status"]>>("all");

  const { data: lifetime, isLoading: loadingLifetime } = useDriverLifetimeStats(restaurantId, driver?.id, open);
  const { data: orders = [], isLoading: loadingOrders } = useDriverOrders(
    restaurantId,
    driver?.id,
    { period, status: statusFilter },
    open,
  );

  if (!driver) return null;

  const initial = driver.name.charAt(0).toUpperCase();

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-2xl overflow-y-auto p-0">
        <SheetHeader className="p-6 border-b sticky top-0 bg-background z-10">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-semibold text-lg">
                {initial}
              </div>
              <div>
                <SheetTitle className="text-xl">{driver.name}</SheetTitle>
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant={driver.is_active ? "default" : "outline"} className="text-[10px]">
                    {driver.is_active ? "Ativo" : "Inativo"}
                  </Badge>
                  {driver.phone && (
                    <a
                      href={`https://wa.me/55${driver.phone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-muted-foreground hover:text-primary inline-flex items-center gap-1"
                    >
                      <Phone className="h-3 w-3" />
                      {driver.phone}
                    </a>
                  )}
                </div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportDriverOrdersCSV(driver.name, orders)}
              disabled={orders.length === 0}
            >
              <Download className="h-4 w-4 mr-1" /> CSV
            </Button>
          </div>
        </SheetHeader>

        <div className="p-6 space-y-6">
          {/* Lifetime KPIs */}
          <div>
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">Vida toda</h3>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <KpiCard
                icon={<Package className="h-4 w-4" />}
                label="Entregas"
                value={loadingLifetime ? "..." : String(lifetime?.totalDelivered ?? 0)}
              />
              <KpiCard
                icon={<DollarSign className="h-4 w-4" />}
                label="Ganho total"
                value={loadingLifetime ? "..." : `R$ ${(lifetime?.totalEarned ?? 0).toFixed(2)}`}
              />
              <KpiCard
                icon={<Star className="h-4 w-4" />}
                label="Avaliação"
                value={
                  loadingLifetime
                    ? "..."
                    : lifetime && lifetime.ratingCount > 0
                      ? `${lifetime.avgRating.toFixed(1)} (${lifetime.ratingCount})`
                      : "—"
                }
              />
              <KpiCard
                icon={<MessageSquare className="h-4 w-4" />}
                label="Veículo"
                value={driver.vehicle_type || "—"}
              />
            </div>
          </div>

          {/* Chart */}
          {!loadingLifetime && lifetime && lifetime.totalDelivered > 0 && (
            <Card className="p-4">
              <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-3">
                Entregas — últimos 30 dias
              </div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={lifetime.daily}>
                    <XAxis dataKey="date" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 10 }} allowDecimals={false} width={24} />
                    <Tooltip
                      contentStyle={{
                        background: "hsl(var(--background))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 6,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Filters + List */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Histórico ({orders.length})
              </h3>
              <div className="flex gap-2">
                <Select value={period} onValueChange={(v) => setPeriod(v as StatsPeriod)}>
                  <SelectTrigger className="h-8 text-xs w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(periodLabels) as StatsPeriod[]).map((k) => (
                      <SelectItem key={k} value={k}>{periodLabels[k]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
                  <SelectTrigger className="h-8 text-xs w-[130px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    <SelectItem value="delivered">Entregues</SelectItem>
                    <SelectItem value="out_for_delivery">Em rota</SelectItem>
                    <SelectItem value="cancelled">Canceladas</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {loadingOrders ? (
              <div className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
            ) : orders.length === 0 ? (
              <Card className="p-8 text-center text-sm text-muted-foreground">
                Nenhuma entrega no período selecionado.
              </Card>
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead className="text-xs">Pedido</TableHead>
                        <TableHead className="text-xs">Cliente</TableHead>
                        <TableHead className="text-xs hidden sm:table-cell">Bairro</TableHead>
                        <TableHead className="text-xs text-right">Taxa</TableHead>
                        <TableHead className="text-xs hidden sm:table-cell">Quando</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {orders.map((o: any) => (
                        <TableRow key={o.id}>
                          <TableCell className="font-medium text-sm">#{o.order_number}</TableCell>
                          <TableCell className="text-sm">{o.customer_name || "—"}</TableCell>
                          <TableCell className="text-sm hidden sm:table-cell text-muted-foreground">
                            {o.delivery_neighborhood || "—"}
                          </TableCell>
                          <TableCell className="text-sm text-right tabular-nums">
                            R$ {Number(o.delivery_fee || 0).toFixed(2)}
                          </TableCell>
                          <TableCell className="text-xs hidden sm:table-cell text-muted-foreground">
                            {format(new Date(o.created_at), "dd/MM HH:mm", { locale: ptBR })}
                          </TableCell>
                          <TableCell>
                            <Badge variant={statusVariant[o.status] || "outline"} className="text-[10px]">
                              {statusLabels[o.status] || o.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function KpiCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-1.5 text-muted-foreground mb-1">
        {icon}
        <span className="text-[10px] uppercase tracking-wide">{label}</span>
      </div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </Card>
  );
}
