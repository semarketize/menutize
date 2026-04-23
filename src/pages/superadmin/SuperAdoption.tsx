import { useMemo, useState } from "react";
import { BarChart3, Calculator, Gift, MessageSquareDashed, Search, ShoppingCart, Store, UtensilsCrossed, Users } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";
import { AdoptionPeriod, useSuperFeatureAdoption } from "@/hooks/useSuperFeatureAdoption";

const moduleIcons = {
  crm: <Users className="h-4 w-4" />,
  cmv: <Calculator className="h-4 w-4" />,
  pos: <ShoppingCart className="h-4 w-4" />,
  kds: <UtensilsCrossed className="h-4 w-4" />,
  whatsapp: <MessageSquareDashed className="h-4 w-4" />,
  coupons: <Gift className="h-4 w-4" />,
};

export default function SuperAdoption() {
  const [period, setPeriod] = useState<AdoptionPeriod>("30d");
  const [search, setSearch] = useState("");
  const { data, isLoading } = useSuperFeatureAdoption(period);

  const filteredRestaurants = useMemo(() => {
    const restaurants = data?.restaurants || [];
    if (!search) return restaurants;

    const normalizedSearch = search.toLowerCase();
    return restaurants.filter((restaurant) =>
      restaurant.name.toLowerCase().includes(normalizedSearch) ||
      (restaurant.slug || "").toLowerCase().includes(normalizedSearch),
    );
  }, [data?.restaurants, search]);

  const totalRestaurants = data?.totalRestaurants || 0;
  const modules = data?.modules || [];
  const chartData = data?.chartData || [];
  const currentLabel = data?.currentLabel || "Período atual";
  const previousLabel = data?.previousLabel || "Período anterior";

  const mostAdopted = modules.reduce<(typeof modules)[number] | null>((leader, module) => {
    if (!leader || module.currentCount > leader.currentCount) return module;
    return leader;
  }, null);

  const leastAdopted = modules.reduce<(typeof modules)[number] | null>((leader, module) => {
    if (!leader || module.currentCount < leader.currentCount) return module;
    return leader;
  }, null);

  const multiModuleRestaurants = (data?.restaurants || []).filter((restaurant) => restaurant.activeModules >= 3).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Adoção por funcionalidade"
        description="Acompanhe quais módulos já viraram rotina operacional na base e compare a evolução entre períodos."
        icon={<BarChart3 className="h-5 w-5 text-primary" />}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        {modules.map((module) => {
          const trendLabel = `${module.changeRate >= 0 ? "+" : ""}${module.changeRate.toFixed(0)}%`;

          return (
            <SuperAdminMetricCard
              key={module.key}
              title={module.label}
              value={String(module.currentCount)}
              description={`${currentLabel} · ${module.previousCount} no período anterior`}
              icon={moduleIcons[module.key]}
              trend={trendLabel}
              tone={module.change >= 0 ? "success" : "warning"}
            />
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr,0.8fr]">
        <SuperAdminSurface
          title="Comparativo por módulo"
          description="Restaurantes com uso ativo em cada funcionalidade no recorte selecionado."
          action={
            <Select value={period} onValueChange={(value: AdoptionPeriod) => setPeriod(value)}>
              <SelectTrigger className="w-[180px]">
                <SelectValue placeholder="Período" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="7d">Últimos 7 dias</SelectItem>
                <SelectItem value="30d">Últimos 30 dias</SelectItem>
                <SelectItem value="90d">Últimos 90 dias</SelectItem>
              </SelectContent>
            </Select>
          }
        >
          {isLoading ? (
            <div className="py-10 text-sm text-muted-foreground">Carregando adoção por funcionalidade...</div>
          ) : (
            <div className="space-y-4">
              <div className="h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={10}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="module" fontSize={12} />
                    <YAxis fontSize={12} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="current" name={currentLabel} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="previous" name={previousLabel} fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {modules.map((module) => (
                  <div key={module.key} className="rounded-lg border border-border bg-card px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-foreground">{module.label}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {module.currentCount}/{Math.max(totalRestaurants, 1)} restaurantes no período
                        </p>
                      </div>
                      <SuperAdminStatusBadge
                        label={`${module.change >= 0 ? "+" : ""}${module.change}`}
                        tone={module.change >= 0 ? "success" : "warning"}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SuperAdminSurface>

        <div className="space-y-6">
          <SuperAdminSurface title="Leitura executiva" description="Resumo para priorizar expansão dos módulos.">
            <div className="space-y-3">
              <SummaryRow label="Base analisada" value={`${totalRestaurants} restaurantes`} tone="default" />
              <SummaryRow label="Líder de adoção" value={mostAdopted ? `${mostAdopted.label} · ${mostAdopted.currentCount}` : "—"} tone="success" />
              <SummaryRow label="Menor penetração" value={leastAdopted ? `${leastAdopted.label} · ${leastAdopted.currentCount}` : "—"} tone="warning" />
              <SummaryRow label="Operações multi-módulo" value={`${multiModuleRestaurants} com 3+ módulos`} tone="success" />
            </div>
          </SuperAdminSurface>

          <SuperAdminSurface title="Oportunidades imediatas" description="Onde acelerar ativação para aumentar valor percebido.">
            <div className="space-y-3">
              {modules
                .slice()
                .sort((a, b) => a.currentCount - b.currentCount)
                .slice(0, 3)
                .map((module) => (
                  <div key={module.key} className="rounded-lg border border-border bg-card px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium text-foreground">Expandir {module.label}</p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {Math.max(totalRestaurants - module.currentCount, 0)} restaurantes ainda não ativaram o módulo neste período.
                        </p>
                      </div>
                      <SuperAdminStatusBadge label={`${module.currentCount}/${Math.max(totalRestaurants, 1)}`} tone="warning" />
                    </div>
                  </div>
                ))}
            </div>
          </SuperAdminSurface>
        </div>
      </div>

      <SuperAdminSurface title="Adoção por restaurante" description="Visão granular das funcionalidades usadas por cada operação no período selecionado.">
        <div className="mb-4 max-w-md">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar restaurante por nome ou slug"
              className="pl-9"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 text-sm text-muted-foreground">Carregando restaurantes...</div>
        ) : filteredRestaurants.length === 0 ? (
          <SuperAdminEmptyState
            title="Nenhum restaurante encontrado"
            description="Ajuste a busca para localizar operações e revisar adoção por módulo."
          />
        ) : (
          <div className="space-y-3">
            {filteredRestaurants.map((restaurant) => (
              <div key={restaurant.id} className="rounded-lg border border-border bg-card px-4 py-4">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{restaurant.name}</p>
                      <SuperAdminStatusBadge
                        label={`${restaurant.activeModules} módulos ativos`}
                        tone={restaurant.activeModules >= 3 ? "success" : restaurant.activeModules > 0 ? "warning" : "muted"}
                      />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{restaurant.slug || "Sem slug"}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {modules.map((module) => (
                      <SuperAdminStatusBadge
                        key={`${restaurant.id}-${module.key}`}
                        label={module.label}
                        tone={restaurant.modules[module.key] ? "success" : "muted"}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SuperAdminSurface>
    </div>
  );
}

function SummaryRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "default" | "success" | "warning";
}) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border bg-card px-4 py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-medium text-foreground">{value}</span>
        <SuperAdminStatusBadge
          label={tone === "success" ? "Alta" : tone === "warning" ? "Atenção" : "Base"}
          tone={tone}
        />
      </div>
    </div>
  );
}