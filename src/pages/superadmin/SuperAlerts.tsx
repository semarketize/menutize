import { AlertTriangle, MessageSquareWarning, Store, Users } from "lucide-react";
import { useSuperDashboard, useSuperRestaurants, useSuperUsers, useSuperWhatsAppOperations } from "@/hooks/useSuperAdmin";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";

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
      title: restaurant.name,
      description: "Restaurante inativo e fora da operação global.",
      tone: "warning" as const,
      badge: "Operação",
    })),
    ...inconsistentUsers.map((user) => ({
      id: `user-${user.user_id}`,
      title: user.email || user.full_name,
      description: "Usuário com acesso inconsistente ou provisionamento incompleto.",
      tone: "danger" as const,
      badge: "Acesso",
    })),
    ...erroredIntegrations.map((integration) => ({
      id: `wa-${integration.id}`,
      title: integration.restaurant_name,
      description: integration.last_error || "Canal de WhatsApp com falha de conexão.",
      tone: "danger" as const,
      badge: "WhatsApp",
    })),
  ];

  const isLoading = loadingRestaurants || loadingUsers || loadingWhatsApp;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SuperAdminMetricCard title="Alertas totais" value={String(alerts.length)} description="Itens que pedem ação do time" icon={<AlertTriangle className="h-4 w-4" />} tone={alerts.length ? "danger" : "success"} />
        <SuperAdminMetricCard title="Restaurantes inativos" value={String(inactiveRestaurants.length)} description="Operações paradas na rede" icon={<Store className="h-4 w-4" />} tone={inactiveRestaurants.length ? "warning" : "success"} />
        <SuperAdminMetricCard title="Acessos inconsistentes" value={String(inconsistentUsers.length)} description="Usuários para revisão" icon={<Users className="h-4 w-4" />} tone={inconsistentUsers.length ? "warning" : "success"} />
        <SuperAdminMetricCard title="Receita hoje" value={revenueToday.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} description={`${ordersToday} pedidos monitorados`} icon={<MessageSquareWarning className="h-4 w-4" />} />
      </div>

      <SuperAdminSurface title="Central de alertas" description="Priorize correções operacionais, de acesso e de integração.">
        {isLoading ? (
          <div className="py-10 text-sm text-muted-foreground">Carregando alertas...</div>
        ) : alerts.length === 0 ? (
          <SuperAdminEmptyState title="Nenhum alerta crítico" description="A operação global está estável neste momento." />
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <div key={alert.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card px-4 py-4 md:flex-row md:items-start md:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-foreground">{alert.title}</p>
                    <SuperAdminStatusBadge label={alert.badge} tone={alert.tone} />
                  </div>
                  <p className="text-sm text-muted-foreground">{alert.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </SuperAdminSurface>
    </div>
  );
}