import { useMemo, useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, MessageSquareDashed, Search, ServerCrash, Workflow } from "lucide-react";
import { useSuperRestaurants, useSuperWhatsAppOperations } from "@/hooks/useSuperAdmin";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";
import { PageHeader } from "@/components/admin/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type HealthStatus = "healthy" | "warning" | "critical";
type IntegrationStatus = "connected" | "error" | "pending";

export default function SuperHealth() {
  const { data: restaurants = [], isLoading: loadingRestaurants } = useSuperRestaurants();
  const { data: whatsapp, isLoading: loadingWhatsApp } = useSuperWhatsAppOperations();
  const [search, setSearch] = useState("");
  const [operationFilter, setOperationFilter] = useState<"all" | "active" | "inactive">("all");
  const [integrationFilter, setIntegrationFilter] = useState<"all" | IntegrationStatus>("all");
  const [healthFilter, setHealthFilter] = useState<"all" | HealthStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const integrations = whatsapp?.integrations || [];

  const healthRecords = useMemo(() => {
    const integrationMap = new Map(integrations.map((integration) => [integration.restaurant_id, integration]));

    return restaurants.map((restaurant) => {
      const integration = integrationMap.get(restaurant.id);
      const integrationStatus: IntegrationStatus = !integration || !integration.configured
        ? "pending"
        : integration.connection_status === "error"
          ? "error"
          : integration.connection_status === "connected"
            ? "connected"
            : "pending";

      const healthStatus: HealthStatus = !restaurant.is_active
        ? "warning"
        : integrationStatus === "error"
          ? "critical"
          : integrationStatus === "pending"
            ? "warning"
            : "healthy";

      return {
        ...restaurant,
        integrationStatus,
        healthStatus,
        integration,
        failureLabel:
          integrationStatus === "error"
            ? integration?.last_error || "Falha de integração"
            : integrationStatus === "pending"
              ? "Setup ou conexão pendente"
              : "Sem falhas críticas",
      };
    });
  }, [integrations, restaurants]);

  const filteredRecords = healthRecords.filter((record) => {
    const matchesSearch = !search || record.name.toLowerCase().includes(search.toLowerCase()) || record.phone.includes(search) || (record.slug || "").toLowerCase().includes(search.toLowerCase());
    const matchesOperation = operationFilter === "all" || (operationFilter === "active" ? !!record.is_active : !record.is_active);
    const matchesIntegration = integrationFilter === "all" || record.integrationStatus === integrationFilter;
    const matchesHealth = healthFilter === "all" || record.healthStatus === healthFilter;
    return matchesSearch && matchesOperation && matchesIntegration && matchesHealth;
  });

  const selectedRecord = healthRecords.find((record) => record.id === selectedId) || null;
  const activeRestaurants = healthRecords.filter((record) => record.is_active).length;
  const inactiveRestaurants = healthRecords.length - activeRestaurants;
  const connected = healthRecords.filter((record) => record.integrationStatus === "connected").length;
  const withError = healthRecords.filter((record) => record.integrationStatus === "error").length;
  const pending = healthRecords.filter((record) => record.integrationStatus === "pending").length;
  const critical = healthRecords.filter((record) => record.healthStatus === "critical").length;
  const isLoading = loadingRestaurants || loadingWhatsApp;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saúde da Plataforma"
        description="Monitore integrações, falhas e indisponibilidades com filtros operacionais e leitura por restaurante."
        icon={<ServerCrash className="h-5 w-5 text-primary" />}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <SuperAdminMetricCard title="Operações ativas" value={String(activeRestaurants)} description="Restaurantes em operação" icon={<CheckCircle2 className="h-4 w-4" />} tone="success" />
        <SuperAdminMetricCard title="Operações pausadas" value={String(inactiveRestaurants)} description="Unidades que pedem revisão" icon={<AlertTriangle className="h-4 w-4" />} tone={inactiveRestaurants ? "warning" : "success"} />
        <SuperAdminMetricCard title="WhatsApp conectado" value={String(connected)} description="Integrações saudáveis" icon={<MessageSquareDashed className="h-4 w-4" />} tone={connected ? "success" : "muted"} />
        <SuperAdminMetricCard title="Pendências de setup" value={String(pending)} description="Configuração ou conexão incompleta" icon={<Activity className="h-4 w-4" />} tone={pending ? "warning" : "success"} />
        <SuperAdminMetricCard title="Falhas críticas" value={String(critical)} description="Restaurantes com risco operacional" icon={<Workflow className="h-4 w-4" />} tone={critical ? "danger" : "success"} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr,0.8fr]">
        <SuperAdminSurface title="Monitoramento por restaurante" description="Filtre por operação, integração e nível de saúde para identificar gargalos rapidamente.">
          <div className="mb-4 grid gap-3 lg:grid-cols-[1.3fr,0.8fr,0.8fr,0.8fr]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por restaurante, slug ou telefone" className="pl-9" />
            </div>

            <Select value={operationFilter} onValueChange={(value: "all" | "active" | "inactive") => setOperationFilter(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Operação" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toda operação</SelectItem>
                <SelectItem value="active">Ativos</SelectItem>
                <SelectItem value="inactive">Inativos</SelectItem>
              </SelectContent>
            </Select>

            <Select value={integrationFilter} onValueChange={(value: "all" | IntegrationStatus) => setIntegrationFilter(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Integração" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toda integração</SelectItem>
                <SelectItem value="connected">Conectado</SelectItem>
                <SelectItem value="pending">Pendente</SelectItem>
                <SelectItem value="error">Com erro</SelectItem>
              </SelectContent>
            </Select>

            <Select value={healthFilter} onValueChange={(value: "all" | HealthStatus) => setHealthFilter(value)}>
              <SelectTrigger>
                <SelectValue placeholder="Saúde" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Toda saúde</SelectItem>
                <SelectItem value="healthy">Saudável</SelectItem>
                <SelectItem value="warning">Atenção</SelectItem>
                <SelectItem value="critical">Crítico</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="py-10 text-sm text-muted-foreground">Carregando saúde da plataforma...</div>
          ) : filteredRecords.length === 0 ? (
            <SuperAdminEmptyState title="Nenhum restaurante encontrado" description="Ajuste os filtros para localizar operações, falhas ou pendências específicas." />
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() => setSelectedId(record.id)}
                  className="w-full rounded-lg border border-border bg-card px-4 py-4 text-left transition-colors hover:bg-muted/20"
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-foreground">{record.name}</p>
                        <SuperAdminStatusBadge label={healthLabel[record.healthStatus]} tone={healthTone[record.healthStatus]} />
                        <SuperAdminStatusBadge label={integrationLabel[record.integrationStatus]} tone={integrationTone[record.integrationStatus]} />
                      </div>
                      <p className="text-sm text-muted-foreground">{record.failureLabel}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                      <span>{record.phone}</span>
                      <span>{record.slug || "Sem slug"}</span>
                      <span>{record.is_active ? "Operação ativa" : "Operação pausada"}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </SuperAdminSurface>

        <div className="space-y-6">
          <SuperAdminSurface title="Resumo executivo" description="Leitura rápida da estabilidade atual da rede.">
            <div className="space-y-3">
              <HealthRow label="Restaurantes ativos" value={`${activeRestaurants}/${healthRecords.length || 0}`} tone="success" />
              <HealthRow label="Integrações com erro" value={String(withError)} tone={withError ? "danger" : "success"} />
              <HealthRow label="Integrações pendentes" value={String(pending)} tone={pending ? "warning" : "success"} />
            </div>
          </SuperAdminSurface>

          <SuperAdminSurface title="Fila de indisponibilidade" description="Itens mais sensíveis que afetam uso ou suporte.">
            <div className="space-y-3">
              {healthRecords.filter((record) => record.healthStatus !== "healthy").slice(0, 5).map((record) => (
                <div key={record.id} className="rounded-lg border border-border bg-card px-4 py-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{record.name}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{record.failureLabel}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setSelectedId(record.id)}>
                      Ver detalhe
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </SuperAdminSurface>
        </div>
      </div>

      <Dialog open={!!selectedRecord} onOpenChange={(open) => setSelectedId(open ? selectedId : null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedRecord?.name}</DialogTitle>
            <DialogDescription>Detalhamento operacional, integração e falhas registradas para este restaurante.</DialogDescription>
          </DialogHeader>

          {selectedRecord ? (
            <div className="grid gap-4 md:grid-cols-2">
              <DetailCard label="Saúde da operação" value={healthLabel[selectedRecord.healthStatus]} badge={<SuperAdminStatusBadge label={healthLabel[selectedRecord.healthStatus]} tone={healthTone[selectedRecord.healthStatus]} />} />
              <DetailCard label="Integração principal" value={integrationLabel[selectedRecord.integrationStatus]} badge={<SuperAdminStatusBadge label={integrationLabel[selectedRecord.integrationStatus]} tone={integrationTone[selectedRecord.integrationStatus]} />} />
              <DetailCard label="Telefone" value={selectedRecord.phone} />
              <DetailCard label="Slug" value={selectedRecord.slug || "Não configurado"} />
              <DetailCard label="Modo de entrega" value={selectedRecord.delivery_mode || "Não informado"} />
              <DetailCard label="Operação" value={selectedRecord.is_active ? "Ativa" : "Pausada"} />
              <div className="md:col-span-2 rounded-lg border border-border bg-muted/20 px-4 py-4">
                <p className="text-sm font-medium text-foreground">Falha ou pendência atual</p>
                <p className="mt-2 text-sm text-muted-foreground">{selectedRecord.failureLabel}</p>
              </div>
              <div className="md:col-span-2 rounded-lg border border-border bg-muted/20 px-4 py-4">
                <p className="text-sm font-medium text-foreground">Último status da integração</p>
                <p className="mt-2 text-sm text-muted-foreground">{selectedRecord.integration?.last_status_at || selectedRecord.integration?.updated_at || "Sem atualização registrada"}</p>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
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

function DetailCard({ label, value, badge }: { label: string; value: string; badge?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{label}</p>
        {badge}
      </div>
      <p className="mt-2 font-medium text-foreground">{value}</p>
    </div>
  );
}

const healthLabel: Record<HealthStatus, string> = {
  healthy: "Saudável",
  warning: "Atenção",
  critical: "Crítico",
};

const healthTone: Record<HealthStatus, "success" | "warning" | "danger"> = {
  healthy: "success",
  warning: "warning",
  critical: "danger",
};

const integrationLabel: Record<IntegrationStatus, string> = {
  connected: "Conectado",
  error: "Com erro",
  pending: "Pendente",
};

const integrationTone: Record<IntegrationStatus, "success" | "warning" | "danger"> = {
  connected: "success",
  error: "danger",
  pending: "warning",
};