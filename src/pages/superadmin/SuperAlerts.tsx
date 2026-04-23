import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, MessageSquareWarning, ShieldAlert, Store, Users, Workflow } from "lucide-react";
import { useSuperDashboard, useSuperRestaurants, useSuperUsers, useSuperWhatsAppOperations } from "@/hooks/useSuperAdmin";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function SuperAlerts() {
  const { data: restaurants = [], isLoading: loadingRestaurants } = useSuperRestaurants();
  const { data: users = [], isLoading: loadingUsers } = useSuperUsers();
  const { data: whatsapp, isLoading: loadingWhatsApp } = useSuperWhatsAppOperations();
  const { ordersToday, revenueToday } = useSuperDashboard();

  const inactiveRestaurants = restaurants.filter((restaurant) => !restaurant.is_active);
  const inconsistentUsers = users.filter((user) => user.provisioning_inconsistent);
  const erroredIntegrations = (whatsapp?.integrations || []).filter(
    (integration) => integration.connection_status === "error" || integration.status === "error"
  );

  const alerts = [
    ...inactiveRestaurants.map((restaurant) => ({
      id: `restaurant-${restaurant.id}`,
      type: "restaurant" as const,
      priority: "high" as const,
      title: restaurant.name,
      description: "Restaurante inativo e fora da operação global.",
      tone: "warning" as const,
      badge: "Operação",
      actionLabel: "Abrir restaurantes",
      actionTo: "/superadmin/restaurants",
      secondaryActionLabel: "Painel do restaurante",
      secondaryActionTo: restaurant.slug ? `/menu/${restaurant.slug}/delivery` : "/superadmin/restaurants",
    })),
    ...inconsistentUsers.map((user) => ({
      id: `user-${user.user_id}`,
      type: "access" as const,
      priority: "critical" as const,
      title: user.email || user.full_name,
      description: "Usuário com acesso inconsistente ou provisionamento incompleto.",
      tone: "danger" as const,
      badge: "Acesso",
      actionLabel: "Revisar usuários",
      actionTo: "/superadmin/users",
      secondaryActionLabel: "Governança",
      secondaryActionTo: "/superadmin/users",
    })),
    ...erroredIntegrations.map((integration) => ({
      id: `wa-${integration.id}`,
      type: "whatsapp" as const,
      priority: "critical" as const,
      title: integration.restaurant_name,
      description: integration.last_error || "Canal de WhatsApp com falha de conexão.",
      tone: "danger" as const,
      badge: "WhatsApp",
      actionLabel: "Abrir provisionamento",
      actionTo: "/superadmin/whatsapp-strategy",
      secondaryActionLabel: "Saúde da plataforma",
      secondaryActionTo: "/superadmin/health",
    })),
  ].sort((a, b) => priorityWeight[b.priority] - priorityWeight[a.priority]);

  const isLoading = loadingRestaurants || loadingUsers || loadingWhatsApp;
  const criticalAlerts = alerts.filter((alert) => alert.priority === "critical");
  const highAlerts = alerts.filter((alert) => alert.priority === "high");
  const groupedAlerts = [
    {
      key: "critical",
      title: "Prioridade máxima",
      description: "Falhas que afetam acesso, continuidade da operação ou integração crítica.",
      items: criticalAlerts,
      tone: "danger" as const,
    },
    {
      key: "high",
      title: "Acompanhar hoje",
      description: "Pendências operacionais que exigem ação para retomar ritmo da rede.",
      items: highAlerts,
      tone: "warning" as const,
    },
  ].filter((group) => group.items.length > 0);

  const quickActions = [
    {
      title: "Revisar restaurantes",
      description: `${inactiveRestaurants.length} unidades inativas ou com baixa prontidão operacional.`,
      to: "/superadmin/restaurants",
    },
    {
      title: "Auditar acessos",
      description: `${inconsistentUsers.length} usuários pedem reparo de papel ou provisionamento.`,
      to: "/superadmin/users",
    },
    {
      title: "Abrir provisionamento WhatsApp",
      description: `${erroredIntegrations.length} unidades com erro precisam revisão da instância ou novo QR.`,
      to: "/superadmin/whatsapp-strategy",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Central de Alertas"
        description="Pendências priorizadas com próximo passo claro para acelerar decisões operacionais e de governança."
        icon={<ShieldAlert className="h-5 w-5 text-primary" />}
      >
        <Button asChild>
          <Link to="/superadmin/health">
            Ver saúde da plataforma
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SuperAdminMetricCard title="Alertas totais" value={String(alerts.length)} description="Itens que pedem ação do time" icon={<AlertTriangle className="h-4 w-4" />} tone={alerts.length ? "danger" : "success"} />
        <SuperAdminMetricCard title="Prioridade máxima" value={String(criticalAlerts.length)} description="Itens com maior risco operacional" icon={<Workflow className="h-4 w-4" />} tone={criticalAlerts.length ? "danger" : "success"} />
        <SuperAdminMetricCard title="Restaurantes inativos" value={String(inactiveRestaurants.length)} description="Operações paradas na rede" icon={<Store className="h-4 w-4" />} tone={inactiveRestaurants.length ? "warning" : "success"} />
        <SuperAdminMetricCard title="Acessos inconsistentes" value={String(inconsistentUsers.length)} description="Usuários para revisão" icon={<Users className="h-4 w-4" />} tone={inconsistentUsers.length ? "warning" : "success"} />
        <SuperAdminMetricCard title="Receita hoje" value={revenueToday.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} description={`${ordersToday} pedidos monitorados`} icon={<MessageSquareWarning className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr,0.7fr]">
        <SuperAdminSurface title="Fila priorizada" description="Os alertas já vêm ordenados por impacto e urgência.">
          {isLoading ? (
            <div className="py-10 text-sm text-muted-foreground">Carregando alertas...</div>
          ) : alerts.length === 0 ? (
            <SuperAdminEmptyState title="Nenhum alerta crítico" description="A operação global está estável neste momento." />
          ) : (
            <div className="space-y-5">
              {groupedAlerts.map((group) => (
                <section key={group.key} className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-semibold text-foreground">{group.title}</h2>
                        <SuperAdminStatusBadge label={`${group.items.length} itens`} tone={group.tone} />
                      </div>
                      <p className="text-sm text-muted-foreground">{group.description}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {group.items.map((alert) => (
                      <article key={alert.id} className="rounded-lg border border-border bg-card px-4 py-4">
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium text-foreground">{alert.title}</p>
                              <SuperAdminStatusBadge label={alert.badge} tone={alert.tone} />
                              <Badge variant="outline">{priorityLabel[alert.priority]}</Badge>
                            </div>
                            <p className="text-sm text-muted-foreground">{alert.description}</p>
                          </div>

                          <div className="flex flex-wrap gap-2 lg:justify-end">
                            <Button asChild size="sm">
                              <Link to={alert.actionTo}>{alert.actionLabel}</Link>
                            </Button>
                            <Button asChild size="sm" variant="outline">
                              <Link to={alert.secondaryActionTo}>{alert.secondaryActionLabel}</Link>
                            </Button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </SuperAdminSurface>

        <div className="space-y-6">
          <SuperAdminSurface title="Ações rápidas" description="Atalhos para atuar nos principais gargalos do dia.">
            <div className="space-y-3">
              {quickActions.map((action) => (
                <div key={action.title} className="rounded-lg border border-border bg-card px-4 py-4">
                  <p className="font-medium text-foreground">{action.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{action.description}</p>
                  <Button asChild variant="outline" size="sm" className="mt-3">
                    <Link to={action.to}>
                      Abrir
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              ))}
            </div>
          </SuperAdminSurface>

          <SuperAdminSurface title="Leitura executiva" description="Resumo do que merece atenção imediata.">
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                <span className="font-medium text-foreground">{criticalAlerts.length}</span> alertas bloqueiam fluxo crítico de acesso ou integração.
              </p>
              <p>
                <span className="font-medium text-foreground">{inactiveRestaurants.length}</span> restaurantes seguem fora da operação ativa.
              </p>
              <p>
                <span className="font-medium text-foreground">{erroredIntegrations.length}</span> canais de WhatsApp precisam diagnóstico ou reconexão.
              </p>
            </div>
          </SuperAdminSurface>
        </div>
      </div>
    </div>
  );
}

const priorityWeight = {
  critical: 2,
  high: 1,
};

const priorityLabel = {
  critical: "Crítico",
  high: "Hoje",
};