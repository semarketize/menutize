import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Store,
  Unplug,
  Webhook,
  Wifi,
  WifiOff,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/contexts/AuthContext";
import { useSuperWhatsAppOperations, type SuperWhatsAppOperationStatus } from "@/hooks/useSuperAdmin";
import { supabase } from "@/integrations/supabase/client";
import { buildWhatsAppQrDataUrl } from "@/lib/whatsapp-qr";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/admin/PageHeader";
import { SuperAdminEmptyState, SuperAdminMetricCard, SuperAdminStatusBadge, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

const defaultForm = {
  instance_id: "",
  client_token: "",
  token: "",
  country_code: "55",
  area_code: "",
  local_number: "",
};

type SecretFieldKey = "instance_id" | "client_token" | "token";
type StatusFilter = "all" | SuperWhatsAppOperationStatus;

function normalizeDigits(value: string) {
  return value.replace(/\D/g, "");
}

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR");
}

function looksLikeUrl(value: string) {
  return /^https?:\/\//i.test(value.trim());
}

function isInvalidCredentialValue(value: string) {
  const trimmed = value.trim();
  return !trimmed || looksLikeUrl(trimmed) || trimmed.includes("/instances/") || trimmed.includes("/send-text");
}

function maskSecret(value?: string | null) {
  if (!value) return "—";
  if (value.length <= 8) return "•".repeat(value.length);
  return `${value.slice(0, 4)}••••••${value.slice(-4)}`;
}

function compactJson(value: unknown) {
  if (!value) return "—";
  try {
    const stringified = JSON.stringify(value, null, 2);
    return stringified.length > 900 ? `${stringified.slice(0, 900)}...` : stringified;
  } catch {
    return "—";
  }
}

function getStatusTone(status: SuperWhatsAppOperationStatus) {
  switch (status) {
    case "connected":
      return "success" as const;
    case "error":
      return "danger" as const;
    case "pending":
      return "warning" as const;
    case "pending_qr":
    case "awaiting_sync":
    case "ready_for_qr":
      return "default" as const;
  }
}

function getStatusIcon(status: SuperWhatsAppOperationStatus) {
  switch (status) {
    case "connected":
      return Wifi;
    case "error":
      return AlertTriangle;
    case "pending":
      return WifiOff;
    case "pending_qr":
    case "awaiting_sync":
    case "ready_for_qr":
      return QrCode;
  }
}

function getStatusDescription(status: SuperWhatsAppOperationStatus) {
  switch (status) {
    case "pending":
      return "Sem credenciais salvas para esta unidade.";
    case "ready_for_qr":
      return "Instância provisionada e pronta para liberar o QR no painel do restaurante.";
    case "pending_qr":
      return "QR já solicitado, aguardando leitura do número do restaurante.";
    case "awaiting_sync":
      return "Leitura concluída; a sessão ainda está sincronizando.";
    case "connected":
      return "Sessão ativa e pronta para atendimento e automações.";
    case "error":
      return "Há um erro operacional que exige revisão da instância ou novo QR.";
  }
}

function getAdminReadinessCopy(isProvisioned: boolean, status: SuperWhatsAppOperationStatus) {
  if (!isProvisioned) return "Painel admin bloqueado até o provisionamento.";
  if (status === "connected") return "Painel admin já vê a sessão conectada.";
  if (status === "pending_qr" || status === "awaiting_sync") return "Painel admin já liberou o fluxo de QR e acompanha a conexão.";
  return "Painel admin já está pronto para gerar o QR.";
}

export default function SuperWhatsAppAnalysis() {
  const { isSuperAdmin, loading } = useAuth();
  const operationsQuery = useSuperWhatsAppOperations();
  const queryClient = useQueryClient();

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [visibleSecrets, setVisibleSecrets] = useState<Record<SecretFieldKey, boolean>>({
    instance_id: false,
    client_token: false,
    token: false,
  });
  const [form, setForm] = useState(defaultForm);
  const [instanceDiagnostics, setInstanceDiagnostics] = useState<any | null>(null);

  const operations = operationsQuery.data?.restaurantOperations || [];
  const counts = operationsQuery.data?.counts;
  const recentEvents = operationsQuery.data?.recentEvents || [];

  const filteredOperations = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return operations.filter((operation) => {
      const matchesSearch = !normalized
        || operation.restaurant_name.toLowerCase().includes(normalized)
        || (operation.restaurant_slug || "").toLowerCase().includes(normalized)
        || (operation.connected_phone || "").includes(normalized)
        || (operation.display_phone_number || "").includes(normalized);
      const matchesStatus = statusFilter === "all" || operation.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [operations, search, statusFilter]);

  useEffect(() => {
    if (!selectedRestaurantId && filteredOperations.length) {
      setSelectedRestaurantId(filteredOperations[0].restaurant_id);
      return;
    }

    if (selectedRestaurantId && !operations.some((operation) => operation.restaurant_id === selectedRestaurantId)) {
      setSelectedRestaurantId(filteredOperations[0]?.restaurant_id || operations[0]?.restaurant_id || "");
    }
  }, [filteredOperations, operations, selectedRestaurantId]);

  const selectedOperation = useMemo(
    () => operations.find((operation) => operation.restaurant_id === selectedRestaurantId) ?? null,
    [operations, selectedRestaurantId],
  );

  useEffect(() => {
    setForm({
      instance_id: selectedOperation?.provider_instance_id || "",
      client_token: selectedOperation?.provider_client_token || "",
      token: selectedOperation?.provider_token || "",
      country_code: selectedOperation?.integration?.country_code || "55",
      area_code: selectedOperation?.integration?.area_code || "",
      local_number: selectedOperation?.integration?.local_number || "",
    });
    setInstanceDiagnostics(null);
  }, [selectedOperation]);

  const statusQuery = useQuery({
    queryKey: ["super-whatsapp-connection-status", selectedRestaurantId],
    enabled: isSuperAdmin && !!selectedRestaurantId,
    refetchInterval: (query) => {
      const state = query.state.data as any;
      if (state?.connection_status === "not_configured") return 30000;
      return state?.connected ? 15000 : 5000;
    },
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-connection-status", {
        body: { restaurant_id: selectedRestaurantId },
      });
      if (error) throw error;
      return data;
    },
  });

  const currentStatus = statusQuery.data;
  const resolvedIntegration = currentStatus?.integration ?? selectedOperation?.integration ?? null;
  const integrationConfigured = !!(
    resolvedIntegration?.provider_instance_id &&
    resolvedIntegration?.provider_client_token &&
    resolvedIntegration?.provider_token
  );
  const qrCodeSrc = currentStatus?.qr_code_data_url
    || buildWhatsAppQrDataUrl(currentStatus?.qr_code_base64_raw)
    || buildWhatsAppQrDataUrl(currentStatus?.qr_code_base64)
    || buildWhatsAppQrDataUrl(resolvedIntegration?.qr_code_base64)
    || null;
  const validatedConnectedPhone = currentStatus?.display_phone_number
    || currentStatus?.connected_phone
    || resolvedIntegration?.display_phone_number
    || resolvedIntegration?.connected_phone
    || null;

  const saveConfig = useMutation({
    mutationFn: async () => {
      if (!selectedOperation) throw new Error("Selecione um restaurante.");
      if (!form.instance_id || !form.client_token || !form.token) {
        throw new Error("Preencha Instance ID, Client-Token e Token da instância.");
      }
      if (isInvalidCredentialValue(form.client_token)) {
        throw new Error("O Client-Token deve conter apenas o token da conta Z-API.");
      }

      const payload = {
        restaurant_id: selectedOperation.restaurant_id,
        provider: "zapi",
        provider_instance_id: form.instance_id.trim(),
        provider_client_token: form.client_token.trim(),
        provider_token: form.token.trim(),
        country_code: normalizeDigits(form.country_code) || "55",
        area_code: normalizeDigits(form.area_code) || null,
        local_number: normalizeDigits(form.local_number) || null,
        connected_phone: resolvedIntegration?.connected_phone || null,
        display_phone_number: resolvedIntegration?.display_phone_number || null,
        business_name: selectedOperation.restaurant_name || resolvedIntegration?.business_name || null,
        access_token: form.token.trim(),
        phone_number_id: form.instance_id.trim(),
        waba_id: form.instance_id.trim(),
        connection_status: resolvedIntegration?.connection_status || "disconnected",
        status: resolvedIntegration?.status || "disconnected",
        qr_code_url: resolvedIntegration?.qr_code_url || null,
        qr_code_base64: resolvedIntegration?.qr_code_base64 || null,
        webhook_url: resolvedIntegration?.webhook_url || null,
        last_error: null,
      };

      if (selectedOperation.integration) {
        const { error } = await supabase
          .from("whatsapp_integrations")
          .update(payload)
          .eq("restaurant_id", selectedOperation.restaurant_id);
        if (error) throw error;
        return;
      }

      const { error } = await supabase.from("whatsapp_integrations").insert(payload);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Instância provisionada com sucesso.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-operations"] }),
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] }),
        queryClient.invalidateQueries({ queryKey: ["whatsapp-integration"] }),
        queryClient.invalidateQueries({ queryKey: ["whatsapp-connection-status"] }),
      ]);
    },
    onError: (error: any) => toast.error(error?.message || "Não foi possível salvar a instância."),
  });

  const generateQr = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-direct-connect", {
        body: { restaurant_id: selectedRestaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).message || (data as any).error);
      return data;
    },
    onSuccess: async () => {
      toast.success("QR solicitado para a unidade.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-operations"] }),
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] }),
      ]);
    },
    onError: (error: any) => toast.error(error?.message || "Não foi possível gerar o QR."),
  });

  const disconnect = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-disconnect", {
        body: { restaurant_id: selectedRestaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).message || (data as any).error);
      return data;
    },
    onSuccess: async () => {
      toast.success("Sessão desconectada.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-operations"] }),
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] }),
      ]);
    },
    onError: (error: any) => toast.error(error?.message || "Não foi possível desconectar a sessão."),
  });

  const validateInstance = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-instance-diagnostics", {
        body: { restaurant_id: selectedRestaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).message || (data as any).error);
      return data;
    },
    onSuccess: (data) => {
      setInstanceDiagnostics(data);
      toast.success("Diagnóstico atualizado.");
    },
    onError: (error: any) => {
      setInstanceDiagnostics(null);
      toast.error(error?.message || "Não foi possível validar a instância.");
    },
  });

  const toggleSecret = (key: SecretFieldKey) => {
    setVisibleSecrets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!loading && !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>Somente superadministradores podem visualizar esta área.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const summaryCards = [
    { title: "Total", value: String(counts?.total || 0), description: "Restaurantes monitorados", icon: <Store className="h-4 w-4" /> },
    { title: "Pendentes", value: String(counts?.pending || 0), description: "Sem instância provisionada", icon: <AlertTriangle className="h-4 w-4" />, tone: (counts?.pending || 0) > 0 ? "warning" as const : "success" as const },
    { title: "Prontos para QR", value: String((counts?.readyForQr || 0) + (counts?.qrPending || 0) + (counts?.syncing || 0)), description: "Provisionados e aguardando conexão", icon: <QrCode className="h-4 w-4" /> },
    { title: "Conectados", value: String(counts?.connected || 0), description: "Sessões já ativas", icon: <Wifi className="h-4 w-4" />, tone: (counts?.connected || 0) > 0 ? "success" as const : "muted" as const },
    { title: "Com erro", value: String(counts?.error || 0), description: "Exigem revisão manual", icon: <Unplug className="h-4 w-4" />, tone: (counts?.error || 0) > 0 ? "danger" as const : "success" as const },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Provisionamento WhatsApp"
        description="Central por restaurante para provisionar instâncias Z-API, acompanhar pendências e liberar o QR no painel admin da unidade."
        icon={<ShieldCheck className="h-5 w-5 text-primary" />}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {summaryCards.map((card) => (
          <SuperAdminMetricCard
            key={card.title}
            title={card.title}
            value={card.value}
            description={card.description}
            icon={card.icon}
            tone={card.tone}
          />
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[360px,minmax(0,1fr)]">
        <SuperAdminSurface title="Fila por restaurante" description="Prioridade para pendentes, erros e unidades aguardando leitura de QR.">
          <div className="space-y-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por restaurante ou slug" className="pl-9" />
            </div>

            <div className="flex flex-wrap gap-2">
              {[
                ["all", "Todos"],
                ["pending", "Pendentes"],
                ["ready_for_qr", "Prontos para QR"],
                ["pending_qr", "QR pendente"],
                ["awaiting_sync", "Sincronizando"],
                ["connected", "Conectados"],
                ["error", "Com erro"],
              ].map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={statusFilter === value ? "default" : "outline"}
                  size="sm"
                  onClick={() => setStatusFilter(value as StatusFilter)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {operationsQuery.isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-24 w-full" />)}
              </div>
            ) : filteredOperations.length === 0 ? (
              <SuperAdminEmptyState title="Nenhum restaurante encontrado" description="Ajuste a busca ou os filtros para localizar a unidade desejada." />
            ) : (
              <div className="space-y-3">
                {filteredOperations.map((operation) => {
                  const StatusIcon = getStatusIcon(operation.status);
                  return (
                    <button
                      key={operation.restaurant_id}
                      type="button"
                      onClick={() => setSelectedRestaurantId(operation.restaurant_id)}
                      className={cn(
                        "w-full rounded-lg border px-4 py-4 text-left transition-colors hover:bg-muted/20",
                        selectedRestaurantId === operation.restaurant_id ? "border-primary bg-primary/5" : "border-border bg-card",
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-foreground">{operation.restaurant_name}</p>
                            <SuperAdminStatusBadge label={operation.statusLabel} tone={getStatusTone(operation.status)} />
                            <SuperAdminStatusBadge label={operation.restaurant_active ? "Ativo" : "Inativo"} tone={operation.restaurant_active ? "success" : "muted"} />
                          </div>
                          <p className="text-sm text-muted-foreground">{operation.restaurant_slug || "Sem slug"}</p>
                          <p className="text-xs text-muted-foreground">{getStatusDescription(operation.status)}</p>
                        </div>
                        <div className="rounded-md border border-border bg-background p-2 text-muted-foreground">
                          <StatusIcon className="h-4 w-4" />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </SuperAdminSurface>

        <div className="space-y-6">
          {!selectedOperation ? (
            <SuperAdminEmptyState title="Selecione um restaurante" description="Escolha uma unidade para visualizar detalhes, salvar credenciais e operar o QR." />
          ) : (
            <>
              <SuperAdminSurface
                title={selectedOperation.restaurant_name}
                description="Provisionamento manual da instância por unidade com reflexo automático no painel admin do restaurante."
                action={
                  <SuperAdminStatusBadge
                    label={selectedOperation.statusLabel}
                    tone={getStatusTone(selectedOperation.status)}
                  />
                }
              >
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <InfoTile label="Slug" value={selectedOperation.restaurant_slug || "Sem slug"} />
                  <InfoTile label="Canal" value="Z-API" />
                  <InfoTile label="Última atualização" value={formatDateTime(selectedOperation.lastUpdatedAt)} />
                  <InfoTile label="Painel admin" value={getAdminReadinessCopy(selectedOperation.isProvisioned, selectedOperation.status)} />
                </div>
              </SuperAdminSurface>

              <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.05fr),380px]">
                <SuperAdminSurface title="Provisionamento da instância" description="Campos compartilhados e exclusivos por restaurante com salvamento direto na unidade selecionada.">
                  <div className="space-y-6">
                    <div className="grid gap-4 lg:grid-cols-2">
                      <CredentialField
                        label="Instance ID"
                        helper="Exclusivo desta instância/restaurante"
                        value={form.instance_id}
                        visible={visibleSecrets.instance_id}
                        onToggle={() => toggleSecret("instance_id")}
                        onChange={(value) => setForm((prev) => ({ ...prev, instance_id: value }))}
                      />
                      <CredentialField
                        label="Client-Token"
                        helper="Geralmente compartilhado pela conta principal Z-API"
                        value={form.client_token}
                        visible={visibleSecrets.client_token}
                        onToggle={() => toggleSecret("client_token")}
                        onChange={(value) => setForm((prev) => ({ ...prev, client_token: value }))}
                      />
                      <CredentialField
                        label="Token da instância"
                        helper="Exclusivo desta instância/restaurante"
                        value={form.token}
                        visible={visibleSecrets.token}
                        onToggle={() => toggleSecret("token")}
                        onChange={(value) => setForm((prev) => ({ ...prev, token: value }))}
                      />
                    </div>

                    <div className="grid gap-4 rounded-md border border-border bg-muted/10 p-4 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>DDI</Label>
                        <Input value={form.country_code} onChange={(e) => setForm((prev) => ({ ...prev, country_code: normalizeDigits(e.target.value) }))} />
                      </div>
                      <div className="space-y-2">
                        <Label>DDD</Label>
                        <Input value={form.area_code} onChange={(e) => setForm((prev) => ({ ...prev, area_code: normalizeDigits(e.target.value) }))} />
                      </div>
                      <div className="space-y-2">
                        <Label>Número</Label>
                        <Input value={form.local_number} onChange={(e) => setForm((prev) => ({ ...prev, local_number: normalizeDigits(e.target.value) }))} />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending}>
                        {saveConfig.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckSquare className="h-4 w-4" />}
                        Salvar instância
                      </Button>
                      <Button variant="outline" onClick={() => statusQuery.refetch()} disabled={statusQuery.isFetching || !selectedRestaurantId}>
                        <RefreshCw className={cn("h-4 w-4", statusQuery.isFetching && "animate-spin")} />
                        Atualizar status
                      </Button>
                      <Button variant="outline" onClick={() => generateQr.mutate()} disabled={generateQr.isPending || !integrationConfigured}>
                        {generateQr.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
                        Gerar QR
                      </Button>
                      <Button variant="outline" onClick={() => validateInstance.mutate()} disabled={validateInstance.isPending || !integrationConfigured}>
                        {validateInstance.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                        Validar instância
                      </Button>
                      <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending || !integrationConfigured}>
                        <Unplug className="h-4 w-4" />
                        Desconectar
                      </Button>
                    </div>

                    {!integrationConfigured && (
                      <Alert>
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Provisionamento pendente</AlertTitle>
                        <AlertDescription>
                          Salve as credenciais desta unidade para liberar automaticamente o QR no painel administrativo do restaurante.
                        </AlertDescription>
                      </Alert>
                    )}

                    {currentStatus?.last_error && !currentStatus?.connected && (
                      <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertTitle>Último erro do provedor</AlertTitle>
                        <AlertDescription>{currentStatus.last_error}</AlertDescription>
                      </Alert>
                    )}
                  </div>
                </SuperAdminSurface>

                <div className="space-y-6">
                  <SuperAdminSurface title="Status operacional" description="Leitura rápida do que a unidade já pode fazer no painel admin.">
                    <div className="space-y-4">
                      <StatusRow label="Status da unidade" value={selectedOperation.statusLabel} />
                      <StatusRow label="Instância provisionada" value={selectedOperation.isProvisioned ? "Sim" : "Não"} />
                      <StatusRow label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} />
                      <StatusRow label="Último sync" value={formatDateTime(selectedOperation.lastSyncedAt)} />
                      <StatusRow label="Webhook salvo" value={selectedOperation.webhook_url || "Ainda não salvo"} />
                    </div>
                  </SuperAdminSurface>

                  <SuperAdminSurface title="QR e sessão" description="A sessão desta instância é individual por restaurante.">
                    {qrCodeSrc ? (
                      <div className="space-y-3">
                        <div className="mx-auto w-full max-w-[240px] rounded-md border border-border bg-background p-3">
                          <img src={qrCodeSrc} alt="QR Code técnico da integração" className="h-full w-full" />
                        </div>
                        <p className="text-xs text-muted-foreground">Este QR aparece automaticamente também no painel admin da unidade.</p>
                      </div>
                    ) : (
                      <div className="rounded-md border border-dashed border-border bg-muted/10 p-8 text-center text-sm text-muted-foreground">
                        Nenhum QR disponível no momento.
                      </div>
                    )}
                  </SuperAdminSurface>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr),360px]">
                <SuperAdminSurface title="Webhook e diagnóstico" description="Apoio técnico por unidade sem ocupar a navegação principal.">
                  <div className="space-y-4">
                    <Alert>
                      <Webhook className="h-4 w-4" />
                      <AlertTitle>Arquitetura do webhook</AlertTitle>
                      <AlertDescription>
                        O webhook é resolvido por instância/restaurante. Exiba e valide a URL salva desta unidade sem misturar credenciais do perfil logado.
                      </AlertDescription>
                    </Alert>

                    <div className="grid gap-4 md:grid-cols-2">
                      <InfoTile label="Webhook salvo" value={resolvedIntegration?.webhook_url || "Nenhum webhook salvo"} />
                      <InfoTile label="Provider Instance ID" value={resolvedIntegration?.provider_instance_id || "—"} />
                    </div>

                    <Collapsible className="rounded-lg border border-border bg-card px-4 py-3">
                      <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 text-left">
                        <div>
                          <p className="font-medium text-foreground">Diagnóstico bruto da instância</p>
                          <p className="text-sm text-muted-foreground">Expanda para revisar retorno técnico da validação.</p>
                        </div>
                        <Button type="button" variant="outline" size="sm">Ver detalhes</Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-4">
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/20 p-3 text-xs text-foreground">{compactJson(instanceDiagnostics)}</pre>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                </SuperAdminSurface>

                <SuperAdminSurface title="Eventos da unidade" description="Últimos registros filtrados pelo restaurante selecionado.">
                  <div className="space-y-3">
                    {recentEvents.filter((event) => event.restaurant_id === selectedRestaurantId).slice(0, 6).map((event) => (
                      <div key={event.id} className="rounded-lg border border-border bg-card px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">{event.summary || event.status || "Evento"}</p>
                            <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(event.created_at)} · {event.direction || "—"}</p>
                          </div>
                          <SuperAdminStatusBadge label={event.status || "Sem status"} tone={event.error_message ? "danger" : "muted"} />
                        </div>
                      </div>
                    ))}
                    {!recentEvents.some((event) => event.restaurant_id === selectedRestaurantId) && (
                      <div className="rounded-md border border-dashed border-border bg-muted/10 p-6 text-sm text-muted-foreground">
                        Nenhum evento recente para esta unidade.
                      </div>
                    )}
                  </div>
                </SuperAdminSurface>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function CredentialField({
  label,
  helper,
  value,
  visible,
  onToggle,
  onChange,
}: {
  label: string;
  helper: string;
  value: string;
  visible: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-2 rounded-md border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Label>{label}</Label>
          <p className="mt-1 text-xs text-muted-foreground">{helper}</p>
        </div>
        <Button type="button" size="sm" variant="ghost" onClick={onToggle}>
          {visible ? "Ocultar" : "Mostrar"}
        </Button>
      </div>
      <Input value={visible ? value : maskSecret(value)} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-foreground text-right">{value}</span>
    </div>
  );
}
