import { Activity, AlertTriangle, CheckCircle2, MessageSquareDashed } from "lucide-react";
import { useSuperRestaurants, useSuperWhatsAppOperations } from "@/hooks/useSuperAdmin";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";

export default function SuperHealth() {
  const { data: restaurants = [], isLoading: loadingRestaurants } = useSuperRestaurants();
  const { data: whatsapp, isLoading: loadingWhatsApp } = useSuperWhatsAppOperations();

  const activeRestaurants = restaurants.filter((restaurant) => restaurant.is_active).length;
  const inactiveRestaurants = restaurants.length - activeRestaurants;
  const integrations = whatsapp?.integrations || [];
  const connected = integrations.filter((integration) => integration.connection_status === "connected").length;
  const withError = integrations.filter((integration) => integration.connection_status === "error").length;
  const pending = Math.max(restaurants.length - integrations.filter((integration) => integration.configured).length, 0);

  const isLoading = loadingRestaurants || loadingWhatsApp;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SuperAdminMetricCard title="Operações ativas" value={String(activeRestaurants)} description="Restaurantes em operação" icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <SuperAdminMetricCard title="Operações pausadas" value={String(inactiveRestaurants)} description="Unidades que precisam revisão" icon={<AlertTriangle className="h-4 w-4" />} tone={inactiveRestaurants ? "warning" : "success"} />
        <SuperAdminMetricCard title="WhatsApp conectado" value={String(connected)} description="Canais saudáveis" icon={<MessageSquareDashed className="h-4 w-4" />} tone={connected ? "success" : "muted"} />
        <SuperAdminMetricCard title="Setup pendente" value={String(pending)} description="Integrações não concluídas" icon={<Activity className="h-4 w-4" />} tone={pending ? "warning" : "success"} />
      </div>

      <SuperAdminSurface title="Saúde operacional da plataforma" description="Leitura consolidada de estabilidade, conectividade e pendências.">
        {isLoading ? (
          <div className="py-10 text-sm text-muted-foreground">Carregando saúde da plataforma...</div>
        ) : restaurants.length === 0 ? (
          <SuperAdminEmptyState title="Nenhuma operação cadastrada" description="Assim que houver restaurantes ativos, a saúde global aparecerá aqui." />
        ) : (
          <div className="space-y-3">
            <HealthRow label="Restaurantes ativos" value={`${activeRestaurants}/${restaurants.length}`} tone="success" />
            <HealthRow label="Canais com erro" value={String(withError)} tone={withError ? "danger" : "success"} />
            <HealthRow label="Integrações pendentes" value={String(pending)} tone={pending ? "warning" : "success"} />
          </div>
        )}
      </SuperAdminSurface>
    </div>
  );
}

function HealthRow({ label, value, tone }: { label: string; value: string; tone: "success" | "warning" | "danger" }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border bg-card px-4 py-3">
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className="font-medium text-foreground">{value}</span>
        <SuperAdminStatusBadge label={tone === "success" ? "Saudável" : tone === "warning" ? "Atenção" : "Crítico"} tone={tone} />
      </div>
    </div>
  );
}