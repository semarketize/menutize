import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Onboarding } from "@/components/admin/Onboarding";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ShoppingBag, ClipboardList, DollarSign, TrendingUp, Star, ArrowUpRight, ArrowDownRight, Receipt, Target, Users, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, Legend } from "recharts";
import { useDashboardStats } from "@/hooks/useDashboardStats";
import { useRestaurant } from "@/hooks/useRestaurant";
import { PageHeader } from "@/components/admin/PageHeader";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Package } from "lucide-react";
import { DashboardBalanceWidget } from "@/components/admin/DashboardBalanceWidget";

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
  delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa", counter: "Balcão",
};
const paymentLabels: Record<string, string> = {
  pix: "PIX", cash: "Dinheiro", credit_card: "Crédito", debit_card: "Débito", other: "Outro", "não informado": "Não informado",
};

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const PIE_COLORS = ["hsl(var(--primary))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-1">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-56" />
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
        {[...Array(6)].map((_, i) => (
          <Card key={i} className="border-border/40 overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-1 pt-4 px-4">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-8 w-8 rounded-lg" />
            </CardHeader>
            <CardContent className="pb-4 px-4 space-y-2">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-3 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Chart */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <Skeleton className="h-4 w-44" />
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-2 h-[260px] pt-4">
            {[40, 65, 45, 80, 55, 70, 50].map((h, i) => (
              <div key={i} className="flex-1 flex flex-col justify-end gap-1">
                <Skeleton className="w-full rounded-t" style={{ height: `${h}%` }} />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Bottom row */}
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <Skeleton className="h-4 w-32" />
          </CardHeader>
          <CardContent className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="h-4 w-5" />
                <div className="flex-1 space-y-1">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-1.5 w-16 rounded-full" />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <Skeleton className="h-4 w-44" />
          </CardHeader>
          <CardContent className="flex items-center gap-4">
            <Skeleton className="h-[140px] w-[140px] rounded-full" />
            <div className="flex-1 space-y-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Skeleton className="h-2.5 w-2.5 rounded-full" />
                  <Skeleton className="h-3 flex-1" />
                  <Skeleton className="h-3 w-8" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const cardConfigs = [
  { title: "Vendas Hoje", icon: DollarSign, gradient: "from-emerald-500/10 to-emerald-600/5", iconBg: "bg-emerald-500/10", iconColor: "text-emerald-600", link: null },
  { title: "Pedidos Hoje", icon: Receipt, gradient: "from-blue-500/10 to-blue-600/5", iconBg: "bg-blue-500/10", iconColor: "text-blue-600", link: "/admin/orders" },
  { title: "Ticket Médio", icon: Target, gradient: "from-indigo-500/10 to-indigo-600/5", iconBg: "bg-indigo-500/10", iconColor: "text-indigo-600", link: null },
  { title: "Total do Mês", icon: TrendingUp, gradient: "from-violet-500/10 to-violet-600/5", iconBg: "bg-violet-500/10", iconColor: "text-violet-600", link: "/admin/reports" },
  { title: "Pedidos Pendentes", icon: ClipboardList, gradient: "from-amber-500/10 to-amber-600/5", iconBg: "bg-amber-500/10", iconColor: "text-amber-600", link: "/admin/orders" },
  { title: "Avaliação Média", icon: Star, gradient: "from-yellow-500/10 to-yellow-600/5", iconBg: "bg-yellow-500/10", iconColor: "text-yellow-600", link: "/admin/reviews" },
];

const topPeriodLabels = { today: "Hoje", "7days": "7 dias", "30days": "30 dias" } as const;

export default function Dashboard() {
  const { restaurant, isLoading: loadingRestaurant, isError: restaurantError, refetch: refetchRestaurant } = useRestaurant();
  const stats = useDashboardStats();
  const navigate = useNavigate();

  const { user } = useAuth();
  const rid = restaurant?.id;

  // Gross margin from CMV data
  const cmvQuery = useQuery({
    queryKey: ["dashboard-cmv", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const [productsRes, recipesRes, ingredientsRes] = await Promise.all([
        supabase.from("products").select("id, price").eq("restaurant_id", rid!).eq("is_active", true),
        supabase.from("product_recipes").select("product_id, ingredient_id, quantity"),
        supabase.from("ingredients").select("id, cost_per_unit").eq("restaurant_id", rid!),
      ]);
      if (productsRes.error || recipesRes.error || ingredientsRes.error) return null;
      const products = productsRes.data || [];
      const recipes = recipesRes.data || [];
      const ingredients = ingredientsRes.data || [];
      // filter recipes to only this restaurant's products
      const productIds = new Set(products.map(p => p.id));
      const myRecipes = recipes.filter(r => productIds.has(r.product_id));
      if (myRecipes.length === 0) return null;
      // calc average margin
      const ingMap = new Map(ingredients.map(i => [i.id, i.cost_per_unit]));
      const costMap = new Map<string, number>();
      for (const r of myRecipes) {
        const c = ingMap.get(r.ingredient_id) || 0;
        costMap.set(r.product_id, (costMap.get(r.product_id) || 0) + c * r.quantity);
      }
      let totalPrice = 0, totalCost = 0;
      for (const p of products) {
        const cost = costMap.get(p.id);
        if (cost !== undefined) { totalPrice += p.price; totalCost += cost; }
      }
      if (totalPrice === 0) return null;
      return { margin: ((totalPrice - totalCost) / totalPrice) * 100, productsWithRecipe: costMap.size, totalProducts: products.length };
    },
    staleTime: 1000 * 60 * 5,
  });

  if (loadingRestaurant || stats.isLoading) return <DashboardSkeleton />;

  if (restaurantError || stats.isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <p className="text-muted-foreground">Erro ao carregar dados. Verifique sua conexão.</p>
        <Button onClick={() => { refetchRestaurant(); stats.refetch(); }} variant="outline">Tentar novamente</Button>
      </div>
    );
  }

  if (!restaurant) return <Onboarding />;

  const salesVariation = stats.salesYesterday > 0
    ? ((stats.salesToday - stats.salesYesterday) / stats.salesYesterday) * 100
    : stats.salesToday > 0 ? 100 : 0;

  const values = [
    formatCurrency(stats.salesToday),
    String(stats.ordersToday),
    formatCurrency(stats.avgTicket),
    formatCurrency(stats.monthTotal),
    String(stats.pendingOrders),
    stats.avgRating > 0 ? stats.avgRating.toFixed(1) + " ⭐" : "—",
  ];

  const variations: (number | null)[] = [salesVariation, null, null, null, null, null];

  // Pie chart data for order types
  const typeData = Object.entries(stats.ordersByType).map(([key, val]) => ({
    name: orderTypeLabels[key] || key,
    value: val.total,
    count: val.count,
  }));

  // Bar chart data for payment methods
  const paymentData = Object.entries(stats.ordersByPayment)
    .map(([key, val]) => ({
      name: paymentLabels[key] || key,
      total: val.total,
      count: val.count,
    }))
    .sort((a, b) => b.total - a.total);

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" description="Visão geral do seu restaurante" />

      {/* Summary Cards — 6 cards */}
      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3">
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

      {/* Gross Margin Card from CMV */}
      {cmvQuery.data && (
        <Card className="admin-card border-border/40 overflow-hidden relative cursor-pointer" onClick={() => navigate("/admin/cmv")}>
          <div className="absolute inset-0 bg-gradient-to-br from-teal-500/10 to-teal-600/5 pointer-events-none" />
          <CardHeader className="relative flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Margem Bruta Média</CardTitle>
            <div className="admin-stat-icon bg-teal-500/10">
              <Package className="h-4 w-4 text-teal-600" />
            </div>
          </CardHeader>
          <CardContent className="relative pb-4 px-4">
            <div className="text-xl font-bold tracking-tight">{cmvQuery.data.margin.toFixed(1)}%</div>
            <p className="text-[10px] text-muted-foreground mt-1">
              {cmvQuery.data.productsWithRecipe}/{cmvQuery.data.totalProducts} produtos com ficha técnica • Clique para ver CMV →
            </p>
          </CardContent>
        </Card>
      )}

      {/* Pagar.me balance mini-widget (only when onboarding approved) */}
      <DashboardBalanceWidget />

      {/* CRM Quick KPIs */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="admin-card border-border/40 overflow-hidden relative cursor-pointer" onClick={() => navigate("/admin/crm")}>
          <div className="absolute inset-0 bg-gradient-to-br from-pink-500/10 to-pink-600/5 pointer-events-none" />
          <CardHeader className="relative flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Clientes</CardTitle>
            <div className="admin-stat-icon bg-pink-500/10"><Users className="h-4 w-4 text-pink-600" /></div>
          </CardHeader>
          <CardContent className="relative pb-4 px-4">
            <div className="text-xl font-bold tracking-tight">CRM</div>
            <p className="text-[10px] text-muted-foreground mt-1">Gerencie sua base de clientes →</p>
          </CardContent>
        </Card>
        <Card className="admin-card border-border/40 overflow-hidden relative cursor-pointer" onClick={() => navigate("/admin/crm")}>
          <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 to-cyan-600/5 pointer-events-none" />
          <CardHeader className="relative flex flex-row items-center justify-between pb-1 pt-4 px-4">
            <CardTitle className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">Recompra</CardTitle>
            <div className="admin-stat-icon bg-cyan-500/10"><Repeat className="h-4 w-4 text-cyan-600" /></div>
          </CardHeader>
          <CardContent className="relative pb-4 px-4">
            <div className="text-xl font-bold tracking-tight">Insights</div>
            <p className="text-[10px] text-muted-foreground mt-1">Segmentos e campanhas →</p>
          </CardContent>
        </Card>
      </div>

      {/* Sales Chart */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Vendas — Últimos 7 dias</CardTitle>
        </CardHeader>
        <CardContent>
          {stats.chartData.every((d) => d.total === 0) ? (
            <p className="text-muted-foreground text-center py-8 text-sm">Nenhuma venda nos últimos 7 dias.</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={stats.chartData}>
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

      {/* Financial Summary of the Day */}
      <Card className="border-border/40 overflow-hidden relative">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
        <CardHeader className="relative pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <DollarSign className="h-4 w-4 text-primary" /> Resumo Financeiro do Dia
          </CardTitle>
          <p className="text-[11px] text-muted-foreground">{format(new Date(), "EEEE, dd 'de' MMMM", { locale: ptBR })}</p>
        </CardHeader>
        <CardContent className="relative">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
            <div className="space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Receita Bruta</p>
              <p className="text-lg font-bold">{formatCurrency(stats.todayFinancial.gross)}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Receita Líquida</p>
              <p className="text-lg font-bold text-emerald-600">{formatCurrency(stats.todayFinancial.net)}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Taxas de Entrega</p>
              <p className="text-lg font-bold">{formatCurrency(stats.todayFinancial.deliveryFees)}</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Cancelados</p>
              <p className="text-lg font-bold text-destructive">
                {stats.todayFinancial.cancelledCount > 0 ? `${stats.todayFinancial.cancelledCount} (${formatCurrency(stats.todayFinancial.cancelledTotal)})` : "0"}
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {/* By payment */}
            <div className="rounded-lg border bg-background/50 p-3">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Por Forma de Pagamento</p>
              {Object.keys(stats.todayFinancial.byPayment).length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma venda hoje</p>
              ) : (
                <div className="space-y-1.5">
                  {Object.entries(stats.todayFinancial.byPayment)
                    .sort(([, a], [, b]) => b - a)
                    .map(([method, total]) => (
                      <div key={method} className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{paymentLabels[method] || method}</span>
                        <span className="font-medium tabular-nums">{formatCurrency(total)}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* By channel */}
            <div className="rounded-lg border bg-background/50 p-3">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-2">Por Canal de Venda</p>
              {Object.keys(stats.todayFinancial.byChannel).length === 0 ? (
                <p className="text-xs text-muted-foreground">Nenhuma venda hoje</p>
              ) : (
                <div className="space-y-1.5">
                  {Object.entries(stats.todayFinancial.byChannel)
                    .sort(([, a], [, b]) => b - a)
                    .map(([channel, total]) => (
                      <div key={channel} className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{orderTypeLabels[channel] || channel}</span>
                        <span className="font-medium tabular-nums">{formatCurrency(total)}</span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 flex justify-end">
            <Button variant="ghost" size="sm" className="text-xs h-7 gap-1" onClick={() => navigate("/admin/reports")}>
              Ver relatório completo <ArrowUpRight className="h-3 w-3" />
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Top Products + Analytics Row */}
      <div className="grid md:grid-cols-2 gap-6">
        {/* Top 5 Products */}
        <Card className="border-border/40">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" /> Top 5 Produtos
            </CardTitle>
            <div className="flex gap-1">
              {(Object.keys(topPeriodLabels) as Array<keyof typeof topPeriodLabels>).map((p) => (
                <Button
                  key={p}
                  variant={stats.topPeriod === p ? "default" : "ghost"}
                  size="sm"
                  className="text-[10px] h-6 px-2"
                  onClick={() => stats.setTopPeriod(p)}
                >
                  {topPeriodLabels[p]}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            {stats.topProducts.length === 0 ? (
              <p className="text-muted-foreground text-center py-8 text-sm">Nenhuma venda no período.</p>
            ) : (
              <div className="space-y-3">
                {stats.topProducts.map((product, i) => (
                  <div key={product.name} className="flex items-center gap-3">
                    <span className="text-xs font-bold text-muted-foreground w-5 text-right">{i + 1}º</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{product.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {product.quantity} vendidos • {formatCurrency(product.revenue)}
                      </p>
                    </div>
                    <div className="h-1.5 w-16 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary rounded-full"
                        style={{ width: `${(product.quantity / stats.topProducts[0].quantity) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Order Type Distribution */}
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Vendas por Tipo de Pedido</CardTitle>
          </CardHeader>
          <CardContent>
            {typeData.length === 0 ? (
              <p className="text-muted-foreground text-center py-8 text-sm">Nenhuma venda no período.</p>
            ) : (
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="50%" height={180}>
                  <PieChart>
                    <Pie data={typeData} dataKey="value" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={3}>
                      {typeData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => formatCurrency(value)}
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px", color: "hsl(var(--foreground))" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-2">
                  {typeData.map((item, i) => {
                    const total = typeData.reduce((s, d) => s + d.value, 0);
                    const pct = total > 0 ? ((item.value / total) * 100).toFixed(0) : "0";
                    return (
                      <div key={item.name} className="flex items-center gap-2 text-xs">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                        <span className="flex-1 truncate">{item.name}</span>
                        <span className="font-medium">{pct}%</span>
                        <span className="text-muted-foreground">{item.count}x</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Payment Methods */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Vendas por Forma de Pagamento</CardTitle>
        </CardHeader>
        <CardContent>
          {paymentData.length === 0 ? (
            <p className="text-muted-foreground text-center py-8 text-sm">Nenhuma venda no período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(160, paymentData.length * 44)}>
              <BarChart data={paymentData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" horizontal={false} />
                <XAxis type="number" tickFormatter={(v) => formatCurrency(v)} tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 12, fill: "hsl(var(--foreground))" }} width={90} />
                <Tooltip
                  formatter={(value: number) => [formatCurrency(value), "Total"]}
                  contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px", color: "hsl(var(--foreground))" }}
                />
                <Bar dataKey="total" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={24} />
              </BarChart>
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
          {stats.recentOrders.length === 0 ? (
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
                  {stats.recentOrders.map((order) => (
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
