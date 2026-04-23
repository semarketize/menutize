import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { BarChart3, CalendarIcon, Download, FileText, DollarSign, ShoppingBag, Store, TrendingUp } from "lucide-react";
import { SuperDashboardPeriodFilter, SuperDashboardPeriodPreset, useSuperDashboard } from "@/hooks/useSuperAdmin";
import { PageHeader } from "@/components/admin/PageHeader";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exportSuperDashboardCSV, exportSuperDashboardPDF } from "@/lib/export-super-dashboard";
import { toast } from "sonner";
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

const periodOptions: Array<{ value: SuperDashboardPeriodPreset; label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "14d", label: "Últimos 14 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "60d", label: "Últimos 60 dias" },
  { value: "90d", label: "Últimos 90 dias" },
  { value: "max", label: "Máximo" },
  { value: "custom", label: "Personalizado" },
];

export default function SuperDashboard() {
  const [preset, setPreset] = useState<SuperDashboardPeriodPreset>("30d");
  const [customStartDate, setCustomStartDate] = useState<Date | undefined>();
  const [customEndDate, setCustomEndDate] = useState<Date | undefined>();

  const filter = useMemo<SuperDashboardPeriodFilter>(() => {
    if (preset === "custom" && customStartDate && customEndDate) {
      return { preset: "custom", startDate: customStartDate, endDate: customEndDate };
    }
    if (preset === "custom") {
      return { preset: "30d" };
    }
    return { preset };
  }, [preset, customEndDate, customStartDate]);

  const {
    totalRestaurants,
    activeRestaurants,
    ordersPeriod,
    revenuePeriod,
    previousPeriodOrders,
    previousPeriodRevenue,
    averageTicket,
    growthRate,
    chartData,
    currentLabel,
    previousLabel,
    comparisonLabel,
    summaryLabel,
    hasComparison,
    hasOrderData,
    isMaxPeriod,
    isLoading,
  } = useSuperDashboard(filter);

  const fmt = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const growthDisplay = growthRate == null ? "N/D" : `${growthRate >= 0 ? "+" : ""}${growthRate.toFixed(1)}%`;
  const customPeriodReady = preset !== "custom" || (customStartDate && customEndDate);
  const currentPeriodLabel = preset === "custom" && !customPeriodReady ? "Selecione um intervalo" : currentLabel;

  const handlePresetChange = (value: SuperDashboardPeriodPreset) => {
    setPreset(value);
    if (value !== "custom") {
      setCustomStartDate(undefined);
      setCustomEndDate(undefined);
    }
  };

  const customRangeText = customStartDate && customEndDate
    ? `${format(customStartDate, "dd/MM/yyyy", { locale: ptBR })} até ${format(customEndDate, "dd/MM/yyyy", { locale: ptBR })}`
    : "Definir intervalo";

  const exportDisabled = !customPeriodReady || isLoading;

  const exportPayload = {
    periodLabel: summaryLabel,
    comparisonLabel,
    currentLabel,
    previousLabel,
    totalRestaurants,
    activeRestaurants,
    ordersPeriod,
    revenuePeriod,
    previousPeriodOrders,
    previousPeriodRevenue,
    averageTicket,
    growthRate,
    chartData,
  };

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
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={exportDisabled}
              onClick={() => {
                exportSuperDashboardCSV(exportPayload);
                toast.success("CSV do dashboard exportado.");
              }}
            >
              <Download className="h-4 w-4" />
              CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={exportDisabled}
              onClick={() => {
                exportSuperDashboardPDF(exportPayload);
                toast.success("PDF do dashboard exportado.");
              }}
            >
              <FileText className="h-4 w-4" />
              PDF
            </Button>
          </div>
        </PageHeader>

        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={preset} onValueChange={(value: SuperDashboardPeriodPreset) => handlePresetChange(value)}>
              <SelectTrigger className="w-[220px]">
                <SelectValue placeholder="Selecionar período" />
              </SelectTrigger>
              <SelectContent>
                {periodOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {preset === "custom" ? (
              <div className="flex flex-wrap items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="min-w-[220px] justify-start text-left font-normal">
                      <CalendarIcon className="h-4 w-4" />
                      {customRangeText}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      mode="range"
                      selected={customStartDate || customEndDate ? { from: customStartDate, to: customEndDate } : undefined}
                      onSelect={(range) => {
                        setCustomStartDate(range?.from);
                        setCustomEndDate(range?.to);
                      }}
                      numberOfMonths={2}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                {!customPeriodReady ? <SuperAdminStatusBadge label="Selecione início e fim" tone="warning" /> : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <SuperAdminStatusBadge label={currentPeriodLabel} tone="default" />
            <SuperAdminStatusBadge label={hasComparison ? previousLabel : "Sem comparativo"} tone={hasComparison ? "success" : "muted"} />
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Pedidos no período</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{ordersPeriod} pedidos</p>
            <p className="text-sm text-muted-foreground">{currentPeriodLabel}</p>
          </div>
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">GMV</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{fmt(revenuePeriod)}</p>
            <p className="text-sm text-muted-foreground">{summaryLabel}</p>
          </div>
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Ticket médio</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{fmt(averageTicket)}</p>
            <p className="text-sm text-muted-foreground">Receita média por pedido no recorte</p>
          </div>
          <div className="rounded-md border border-border bg-background px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Crescimento</p>
            <p className="mt-1 text-lg font-semibold text-foreground">{growthDisplay}</p>
            <p className="text-sm text-muted-foreground">{comparisonLabel}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <SuperAdminMetricCard title="Restaurantes ativos" value={String(activeRestaurants)} description={`${totalRestaurants} cadastrados na base`} icon={<Store className="h-4 w-4" />} tone="success" />
        <SuperAdminMetricCard title="GMV" value={fmt(revenuePeriod)} description={`Receita consolidada em ${summaryLabel.toLowerCase()}`} icon={<DollarSign className="h-4 w-4" />} trend={growthDisplay} tone={growthRate == null ? "muted" : growthRate >= 0 ? "success" : "warning"} />
        <SuperAdminMetricCard title="Pedidos" value={String(ordersPeriod)} description={fmt(revenuePeriod)} icon={<ShoppingBag className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Ticket médio" value={fmt(averageTicket)} description="Média global por pedido no período" icon={<TrendingUp className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Crescimento" value={growthDisplay} description={comparisonLabel} icon={<BarChart3 className="h-4 w-4" />} tone={growthRate == null ? "muted" : growthRate >= 0 ? "success" : "warning"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.25fr,0.75fr]">
        <SuperAdminSurface title={isMaxPeriod ? "GMV histórico" : "GMV no período"} description={`Evolução do faturamento consolidado em ${summaryLabel.toLowerCase()}.`}>
          {!customPeriodReady ? (
            <SuperAdminEmptyState title="Defina um intervalo" description="Selecione a data inicial e final para carregar os KPIs e gráficos personalizados." />
          ) : !hasOrderData ? (
            <SuperAdminEmptyState title="Sem pedidos no período" description="Ajuste o intervalo para visualizar faturamento e ritmo operacional da rede." />
          ) : (
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} tickFormatter={(v) => `R$${Number(v).toFixed(0)}`} />
                  <Tooltip formatter={(value: number) => [fmt(value), "Faturamento"]} />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="hsl(var(--primary))"
                    fill="hsl(var(--primary) / 0.2)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </SuperAdminSurface>

        <SuperAdminSurface title={isMaxPeriod ? "Pedidos por mês" : "Pedidos por dia"} description="Volume operacional no mesmo recorte para leitura rápida de ritmo da rede.">
          {!customPeriodReady ? (
            <SuperAdminEmptyState title="Aguardando intervalo" description="Conclua a seleção do período personalizado para comparar volume de pedidos." />
          ) : !hasOrderData ? (
            <SuperAdminEmptyState title="Sem volume para exibir" description="Ainda não houve pedidos nessa janela selecionada." />
          ) : (
            <div className="space-y-4">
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

              <div className="rounded-md border border-border bg-background px-4 py-3">
                <p className="text-sm font-medium text-foreground">Resumo analítico</p>
                <p className="mt-1 text-sm text-muted-foreground">{hasComparison ? `${previousLabel} como base comparativa.` : "Comparativo indisponível para a base histórica completa."}</p>
              </div>
            </div>
          )}
        </SuperAdminSurface>
      </div>
    </div>
  );
}
