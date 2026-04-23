import { BarChart3, DollarSign, ShoppingBag, Store } from "lucide-react";
import { useSuperDashboard, useSuperRestaurants } from "@/hooks/useSuperAdmin";
import { SuperAdminMetricCard, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";

export default function SuperMetrics() {
  const { totalRestaurants, ordersToday, ordersMonth, revenueToday, revenueMonth, chartData, isLoading } = useSuperDashboard();
  const { data: restaurants = [] } = useSuperRestaurants();

  const ticketMedio = ordersMonth > 0 ? revenueMonth / ordersMonth : 0;
  const topRestaurants = [...restaurants].slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SuperAdminMetricCard title="GMV hoje" value={revenueToday.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} description={`${ordersToday} pedidos`} icon={<DollarSign className="h-4 w-4" />} />
        <SuperAdminMetricCard title="GMV 30 dias" value={revenueMonth.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} description={`${ordersMonth} pedidos`} icon={<BarChart3 className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Ticket médio" value={ticketMedio.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} description="Média global dos últimos 30 dias" icon={<ShoppingBag className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Restaurantes" value={String(totalRestaurants)} description="Base monitorada" icon={<Store className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr,1fr]">
        <SuperAdminSurface title="Evolução diária" description="Resumo simples do faturamento agregado por dia.">
          {isLoading ? (
            <div className="py-10 text-sm text-muted-foreground">Carregando métricas...</div>
          ) : (
            <div className="space-y-3">
              {chartData.slice(-10).map((point) => (
                <div key={point.date} className="flex items-center justify-between rounded-md border border-border bg-muted/20 px-3 py-2 text-sm">
                  <span className="text-muted-foreground">{point.date}</span>
                  <span className="font-medium text-foreground">
                    {Number(point.total).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SuperAdminSurface>

        <SuperAdminSurface title="Base monitorada" description="Restaurantes priorizados para análise executiva.">
          <div className="space-y-3">
            {topRestaurants.map((restaurant) => (
              <div key={restaurant.id} className="rounded-md border border-border bg-card px-3 py-3">
                <p className="font-medium text-foreground">{restaurant.name}</p>
                <p className="text-sm text-muted-foreground">{restaurant.phone}</p>
              </div>
            ))}
          </div>
        </SuperAdminSurface>
      </div>
    </div>
  );
}