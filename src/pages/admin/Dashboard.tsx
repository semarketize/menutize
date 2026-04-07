import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Onboarding } from "@/components/admin/Onboarding";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ShoppingBag, ClipboardList, DollarSign, TrendingUp, Star, ArrowUpRight, ArrowDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useRestaurant } from "@/hooks/useRestaurant";
import { PageHeader } from "@/components/admin/PageHeader";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useNavigate } from "react-router-dom";

const statusLabels: Record<string, string> = {
  pending: "Pendente", confirmed: "Confirmado", preparing: "Preparando",
  ready: "Pronto", delivered: "Entregue", cancelled: "Cancelado",
};
const statusDotClass: Record<string, string> = {
  pending: "status-dot-pending", confirmed: "status-dot-confirmed",
  preparing: "status-dot-preparing", ready: "status-dot-ready",
  delivered: "status-dot-delivered", cancelled: "status-dot-cancelled",
};
const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa",
};

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-48" />
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        {[...Array(5)].map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-4 rounded" />
            </CardHeader>
            <CardContent><Skeleton className="h-8 w-20" /></CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

const cardConfigs = [
  { title: "Vendas Hoje", icon: DollarSign, gradient: "from-emerald-500/10 to-emerald-600/5", iconBg: "bg-emerald-500/10", iconColor: "text-emerald-600", link: null },
  { title: "Pedidos Pendentes", icon: ClipboardList, gradient: "from-amber-500/10 to-amber-600/5", iconBg: "bg-amber-500/10", iconColor: "text-amber-600", link: "/admin/orders" },
  { title: "Produtos Ativos", icon: ShoppingBag, gradient: "from-blue-500/10 to-blue-600/5", iconBg: "bg-blue-500/10", iconColor: "text-blue-600", link: "/admin/products" },
  { title: "Total do Mês", icon: TrendingUp, gradient: "from-violet-500/10 to-violet-600/5", iconBg: "bg-violet-500/10", iconColor: "text-violet-600", link: "/admin/reports" },
  { title: "Avaliação Média", icon: Star, gradient: "from-yellow-500/10 to-yellow-600/5", iconBg: "bg-yellow-500/10", iconColor: "text-yellow-600", link: "/admin/reviews" },
];

export default function Dashboard() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const { salesToday, salesYesterday, pendingOrders, activeProducts, monthTotal, avgRating, recentOrders, chartData, isLoading, isError, refetch } = useDashboardStats();
  const navigate = useNavigate();

  if (loadingRestaurant || isLoading) return <DashboardSkeleton />;

  if (restaurantError || isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-muted-foreground">Erro ao carregar dados. Verifique sua conexão.</p>
        <Button onClick={() => { refetchRestaurant(); refetch(); }} variant="outline">Tentar novamente</Button>
      </div>
    );
  }

  if (!restaurant) return <Onboarding />;

  const values = [
    formatCurrency(salesToday),
    String(pendingOrders),
    String(activeProducts),
    formatCurrency(monthTotal),
    avgRating > 0 ? avgRating.toFixed(1) + " ⭐" : "—",
  ];

  // Calculate sales variation vs yesterday
  const salesVariation = salesYesterday > 0
    ? ((salesToday - salesYesterday) / salesYesterday) * 100
    : salesToday > 0 ? 100 : 0;

  const variations: (number | null)[] = [
    salesVariation, // Vendas Hoje vs ontem
    null, // Pedidos pendentes - no comparison
    null, // Produtos ativos - no comparison
    null, // Total do mês - no comparison
    null, // Avaliação - no comparison
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Visão geral do seu restaurante" />

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        {cardConfigs.map((card, i) => (
          <Card
            key={card.title}
            className={`admin-card border-border/40 overflow-hidden relative ${card.link ? "cursor-pointer" : ""}`}
            style={{ animationDelay: `${i * 60}ms` }}
            onClick={card.link ? () => navigate(card.link!) : undefined}
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} pointer-events-none`} />
            <CardHeader className="relative flex flex-row items-center justify-between pb-1 pt-4 px-4">
              <CardTitle className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{card.title}</CardTitle>
              <div className={`admin-stat-icon ${card.iconBg}`}>
                <card.icon className={`h-4 w-4 ${card.iconColor}`} />
              </div>
            </CardHeader>
            <CardContent className="relative pb-4 px-4">
              <div className="text-xl font-bold tracking-tight">{values[i]}</div>
              {variations[i] !== null && variations[i] !== 0 && (
                <div className={`flex items-center gap-0.5 mt-1 text-[11px] font-medium ${variations[i]! > 0 ? "text-success" : "text-destructive"}`}>
                  {variations[i]! > 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
                  {Math.abs(variations[i]!).toFixed(0)}% vs ontem
                </div>
              )}
              {card.link && (
                <p className="text-[10px] text-muted-foreground/60 mt-1">Clique para ver detalhes →</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Chart */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Vendas — Últimos 7 dias</CardTitle>
        </CardHeader>
        <CardContent>
          {chartData.every((d) => d.total === 0) ? (
            <p className="text-muted-foreground text-center py-8 text-sm">Nenhuma venda nos últimos 7 dias.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="chartGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <YAxis tickFormatter={(v) => `R$${v}`} className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                <Tooltip
                  formatter={(value: number) => [formatCurrency(value), "Vendas"]}
                  contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px", color: "hsl(var(--foreground))" }}
                />
                <Area type="monotone" dataKey="total" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#chartGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Recent Orders */}
      <Card className="border-border/40">
        <CardHeader className="pb-2 flex flex-row items-center justify-between">
          <CardTitle className="text-sm font-semibold">Pedidos Recentes</CardTitle>
          <Button variant="ghost" size="sm" className="text-xs h-7" onClick={() => navigate("/admin/orders")}>
            Ver todos →
          </Button>
        </CardHeader>
        <CardContent>
          {recentOrders.length === 0 ? (
            <p className="text-muted-foreground text-center py-8 text-sm">Nenhum pedido ainda. Configure seu cardápio para começar a receber pedidos!</p>
          ) : (
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="text-xs">#</TableHead>
                    <TableHead className="text-xs">Cliente</TableHead>
                    <TableHead className="text-xs hidden md:table-cell">Tipo</TableHead>
                    <TableHead className="text-xs">Total</TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                    <TableHead className="text-xs hidden sm:table-cell">Data</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((order) => (
                    <TableRow key={order.id} className="admin-table-row cursor-pointer" onClick={() => navigate("/admin/orders")}>
                      <TableCell className="font-medium text-sm">#{order.order_number}</TableCell>
                      <TableCell className="text-sm">
                        <div className="flex items-center gap-2">
                          <Avatar className="h-6 w-6">
                            <AvatarFallback className="text-[9px] bg-muted text-muted-foreground font-medium">
                              {order.customer_name?.[0]?.toUpperCase() || "?"}
                            </AvatarFallback>
                          </Avatar>
                          <span>{order.customer_name || "—"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline" className="text-[10px] font-normal">{orderTypeLabels[order.order_type] || order.order_type}</Badge>
                      </TableCell>
                      <TableCell className="font-medium text-sm">{formatCurrency(Number(order.total_amount))}</TableCell>
                      <TableCell>
                        <div className="flex items-center text-xs">
                          <span className={`status-dot ${statusDotClass[order.status] || ""}`} />
                          {statusLabels[order.status] || order.status}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs hidden sm:table-cell">
                        {format(new Date(order.created_at), "dd/MM HH:mm", { locale: ptBR })}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
