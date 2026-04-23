import { BarChart3, DollarSign, ShoppingBag, Store, TrendingUp } from "lucide-react";
import { useSuperDashboard } from "@/hooks/useSuperAdmin";
import { PageHeader } from "@/components/admin/PageHeader";
import { SuperAdminMetricCard, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from "recharts";

export default function SuperDashboard() {
  const {
    totalRestaurants,
    activeRestaurants,
    ordersToday,
    revenueToday,
    ordersMonth,
    revenueMonth,
    averageTicket,
    growthRate,
    chartData,
    isLoading,
  } = useSuperDashboard();

  const fmt = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-pulse text-muted-foreground">Carregando...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-border bg-card px-5 py-5">
        <PageHeader
          title="Dashboard Executivo"
          description="Acompanhe a performance da rede com KPIs de operação, receita e crescimento em uma visão única."
          icon={<BarChart3 className="h-5 w-5 text-primary" />}
        />

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Hoje</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{ordersToday} pedidos</p>
            <p className="text-sm text-muted-foreground">{fmt(revenueToday)}</p>
          </div>
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">GMV 30 dias</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{fmt(revenueMonth)}</p>
            <p className="text-sm text-muted-foreground">{ordersMonth} pedidos na janela</p>
          </div>
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Ticket médio</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{fmt(averageTicket)}</p>
            <p className="text-sm text-muted-foreground">Receita média por pedido</p>
          </div>
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Crescimento</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{growthRate >= 0 ? "+" : ""}{growthRate.toFixed(1)}%</p>
            <p className="text-sm text-muted-foreground">Comparado ao período anterior</p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <SuperAdminMetricCard title="Restaurantes ativos" value={String(activeRestaurants)} description={`${totalRestaurants} cadastrados na base`} icon={<Store className="h-4 w-4" />} tone="success" />
        <SuperAdminMetricCard title="GMV" value={fmt(revenueMonth)} description="Receita consolidada dos últimos 30 dias" icon={<DollarSign className="h-4 w-4" />} trend={`${growthRate >= 0 ? "+" : ""}${growthRate.toFixed(1)}%`} tone={growthRate >= 0 ? "success" : "warning"} />
        <SuperAdminMetricCard title="Pedidos hoje" value={String(ordersToday)} description={fmt(revenueToday)} icon={<ShoppingBag className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Ticket médio" value={fmt(averageTicket)} description="Média global por pedido" icon={<TrendingUp className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Crescimento" value={`${growthRate >= 0 ? "+" : ""}${growthRate.toFixed(1)}%`} description="Variação sobre o período anterior" icon={<BarChart3 className="h-4 w-4" />} tone={growthRate >= 0 ? "success" : "warning"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr,0.75fr]">
        <SuperAdminSurface title="GMV diário" description="Evolução do faturamento consolidado dos últimos 30 dias.">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `R$${Number(v).toFixed(0)}`} />
                <Tooltip
                  formatter={(value: number) => [fmt(value), "Faturamento"]}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary) / 0.2)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SuperAdminSurface>

        <SuperAdminSurface title="Pedidos por dia" description="Volume diário para leitura rápida de ritmo operacional.">
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(value: number) => [value, "Pedidos"]} />
                <Bar dataKey="orders" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SuperAdminSurface>
      </div>
    </div>
  );
}
