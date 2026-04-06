import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Onboarding } from "@/components/admin/Onboarding";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ShoppingBag, ClipboardList, DollarSign, TrendingUp, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useRestaurant } from "@/hooks/useRestaurant";
import { PageHeader } from "@/components/admin/PageHeader";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const statusLabels: Record<string, string> = {
  pending: "Pendente", confirmed: "Confirmado", preparing: "Preparando",
  ready: "Pronto", delivered: "Entregue", cancelled: "Cancelado",
};
const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline", confirmed: "secondary", preparing: "default",
  ready: "default", delivered: "secondary", cancelled: "destructive",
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
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-4 rounded" />
            </CardHeader>
            <CardContent><Skeleton className="h-8 w-20" /></CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardHeader><Skeleton className="h-5 w-40" /></CardHeader>
        <CardContent><Skeleton className="h-[300px] w-full" /></CardContent>
      </Card>
      <Card>
        <CardHeader><Skeleton className="h-5 w-36" /></CardHeader>
        <CardContent className="space-y-3">
          {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
        </CardContent>
      </Card>
    </div>
  );
}

const cardStyles = [
  { iconColor: "text-emerald-500", bgIcon: "bg-emerald-500/10" },
  { iconColor: "text-amber-500", bgIcon: "bg-amber-500/10" },
  { iconColor: "text-blue-500", bgIcon: "bg-blue-500/10" },
  { iconColor: "text-violet-500", bgIcon: "bg-violet-500/10" },
  { iconColor: "text-yellow-500", bgIcon: "bg-yellow-500/10" },
];

export default function Dashboard() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const { salesToday, pendingOrders, activeProducts, monthTotal, avgRating, recentOrders, chartData, isLoading, isError, refetch } = useDashboardStats();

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

  const summaryCards = [
    { title: "Vendas Hoje", value: formatCurrency(salesToday), icon: DollarSign, ...cardStyles[0] },
    { title: "Pedidos Pendentes", value: String(pendingOrders), icon: ClipboardList, ...cardStyles[1] },
    { title: "Produtos Ativos", value: String(activeProducts), icon: ShoppingBag, ...cardStyles[2] },
    { title: "Total do Mês", value: formatCurrency(monthTotal), icon: TrendingUp, ...cardStyles[3] },
    { title: "Avaliação Média", value: avgRating > 0 ? avgRating.toFixed(1) + " ⭐" : "—", icon: Star, ...cardStyles[4] },
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="Dashboard" description="Visão geral do seu restaurante" />

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {summaryCards.map((card) => (
          <Card key={card.title} className="transition-all duration-200 hover:shadow-md hover:-translate-y-0.5 border-border/60">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{card.title}</CardTitle>
              <div className={`rounded-xl p-2.5 ${card.bgIcon}`}>
                <card.icon className={`h-5 w-5 ${card.iconColor}`} />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tracking-tight">{card.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-base font-semibold">Vendas — Últimos 7 dias</CardTitle></CardHeader>
        <CardContent>
          {chartData.every((d) => d.total === 0) ? (
            <p className="text-muted-foreground text-center py-8">Nenhuma venda nos últimos 7 dias.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tickFormatter={(v) => `R$${v}`} className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip
                  formatter={(value: number) => [formatCurrency(value), "Vendas"]}
                  contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "var(--radius)", color: "hsl(var(--foreground))" }}
                />
                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card className="border-border/60">
        <CardHeader><CardTitle className="text-base font-semibold">Pedidos Recentes</CardTitle></CardHeader>
        <CardContent>
          {recentOrders.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Nenhum pedido ainda. Configure seu cardápio para começar a receber pedidos!</p>
          ) : (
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
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentOrders.map((order, idx) => (
                    <TableRow key={order.id} className={idx % 2 === 0 ? "bg-muted/30" : ""}>
                      <TableCell className="font-medium">#{order.order_number}</TableCell>
                      <TableCell>{order.customer_name || "—"}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Badge variant="outline">{orderTypeLabels[order.order_type] || order.order_type}</Badge>
                      </TableCell>
                      <TableCell className="font-medium">{formatCurrency(Number(order.total_amount))}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[order.status] || "outline"}>
                          {statusLabels[order.status] || order.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm hidden sm:table-cell">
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
