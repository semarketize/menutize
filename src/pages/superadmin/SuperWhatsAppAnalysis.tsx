import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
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
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
type WebhookMode = "shared" | "per_instance";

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

function normalizeUrl(value?: string | null) {
  if (!value) return null;
  return value.trim().replace(/\/+$/, "");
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
      return "Instância provisionada e pronta para liberar um novo QR no painel do restaurante.";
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

function getNextAction(status: SuperWhatsAppOperationStatus, isProvisioned: boolean) {
  if (!isProvisioned || status === "pending") {
    return {
      title: "Salvar credenciais da instância",
      description: "Cadastre Instance ID, Client-Token e Token para liberar o fluxo no painel do restaurante.",
      icon: CheckSquare,
    };
  }

  if (status === "ready_for_qr") {
    return {
      title: "Gerar o QR da unidade",
      description: "A sessão pode ter sido encerrada fora do painel; gere um novo QR para que o restaurante reconecte o número dele.",
      icon: QrCode,
    };
  }

  if (status === "pending_qr" || status === "awaiting_sync") {
    return {
      title: "Acompanhar leitura e sincronização",
      description: "Confirme a leitura do QR e acompanhe a transição até a conexão estável.",
      icon: RefreshCw,
    };
  }

  if (status === "error") {
    return {
      title: "Revalidar ou reconectar a instância",
      description: "Revise o diagnóstico e, se necessário, gere um novo QR ou reprovisione a unidade.",
      icon: AlertTriangle,
    };
  }

  return {
    title: "Monitorar operação",
    description: "A sessão está ativa. Valide eventos, webhook e consistência da instância por unidade.",
    icon: CheckCircle2,
  };
}

function getHealthLabel(status: SuperWhatsAppOperationStatus) {
  if (status === "connected") return "Operação estável";
  if (status === "error") return "Ação imediata";
  if (status === "pending") return "Aguardando provisionamento";
  if (status === "ready_for_qr") return "Sessão encerrada, pronta para novo QR";
  return "Em ativação";
}

function getLiveStatusLabel(status: SuperWhatsAppOperationStatus) {
  switch (status) {
    case "pending":
      return "Pendente de provisionamento";
    case "ready_for_qr":
      return "Pronto para novo QR";
    case "pending_qr":
      return "QR pendente";
    case "awaiting_sync":
      return "Aguardando sincronização";
    case "connected":
      return "Conectado";
    case "error":
      return "Erro";
  }
}

function getWebhookModeLabel(mode: WebhookMode) {
  return mode === "per_instance" ? "Webhook por instância" : "Webhook único da plataforma";
}

function getWebhookStatus(savedWebhook?: string | null, recommendedWebhook?: string | null) {
  const normalizedSaved = normalizeUrl(savedWebhook);
  const normalizedRecommended = normalizeUrl(recommendedWebhook);

  if (!normalizedSaved) {
    return {
      label: "Webhook não salvo",
      tone: "warning" as const,
      description: "A unidade ainda não tem um webhook salvo no cadastro da instância.",
    };
  }

  if (normalizedRecommended && normalizedSaved === normalizedRecommended) {
    return {
      label: "Usando webhook padrão",
      tone: "success" as const,
      description: "A unidade já está alinhada com o endpoint recomendado pela plataforma.",
    };
  }

  return {
    label: "Precisa revisar",
    tone: "warning" as const,
    description: "O webhook salvo nesta unidade está diferente do endpoint recomendado.",
  };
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

  const configQuery = useQuery({
    queryKey: ["super-whatsapp-config", selectedRestaurantId],
    enabled: isSuperAdmin && !!selectedRestaurantId,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-config", {
        body: selectedRestaurantId ? { restaurant_id: selectedRestaurantId } : {},
      });
      if (error) throw error;
      return data as {
        webhook_mode?: WebhookMode;
        webhook_url?: string | null;
        webhook_explanation?: string;
        can_generate_per_instance_webhook?: boolean;
        setup_steps?: string[];
      };
    },
  });

  const currentStatus = statusQuery.data;
  const resolvedIntegration = currentStatus?.integration ?? selectedOperation?.integration ?? null;
  const resolvedSessionState = currentStatus?.session_state ?? selectedOperation?.sessionState ?? null;
  const webhookMode = configQuery.data?.webhook_mode === "per_instance" ? "per_instance" : "shared";
  const recommendedWebhook = configQuery.data?.webhook_url || null;
  const savedWebhook = resolvedIntegration?.webhook_url || selectedOperation?.webhook_url || null;
  const webhookStatus = getWebhookStatus(savedWebhook, recommendedWebhook);
  const webhookExplanation = configQuery.data?.webhook_explanation
    || "O endpoint receptor é central. O que muda por restaurante é a instância usada para rotear os eventos, não necessariamente a URL do webhook.";
  const integrationConfigured = !!(
    resolvedIntegration?.provider_instance_id
    && resolvedIntegration?.provider_client_token
    && resolvedIntegration?.provider_token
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
        webhook_url: recommendedWebhook || resolvedIntegration?.webhook_url || null,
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

  const copyWebhook = async (value?: string | null) => {
    if (!value) {
      toast.error("Nenhum webhook disponível para copiar.");
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      toast.success("Webhook copiado.");
    } catch {
      toast.error("Não foi possível copiar o webhook.");
    }
  };

  const applyRecommendedWebhook = () => {
    if (!recommendedWebhook) {
      toast.error("Webhook padrão indisponível no momento.");
      return;
    }

    if (!selectedOperation) {
      toast.error("Selecione um restaurante.");
      return;
    }

    saveConfig.mutate();
  };

  const selectedEvents = useMemo(
    () => recentEvents.filter((event) => event.restaurant_id === selectedRestaurantId).slice(0, 6),
    [recentEvents, selectedRestaurantId],
  );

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
    { title: "Em ativação", value: String((counts?.readyForQr || 0) + (counts?.qrPending || 0) + (counts?.syncing || 0)), description: "Provisionados aguardando conexão", icon: <QrCode className="h-4 w-4" /> },
    { title: "Conectados", value: String(counts?.connected || 0), description: "Sessões já ativas", icon: <Wifi className="h-4 w-4" />, tone: (counts?.connected || 0) > 0 ? "success" as const : "muted" as const },
    { title: "Com erro", value: String(counts?.error || 0), description: "Exigem revisão manual", icon: <Unplug className="h-4 w-4" />, tone: (counts?.error || 0) > 0 ? "danger" as const : "success" as const },
  ];

  const selectedStatus = currentStatus?.connection_status === "ready_for_qr"
    ? "ready_for_qr"
    : currentStatus?.connection_status === "pending_qr"
      ? "pending_qr"
      : currentStatus?.connection_status === "awaiting_sync"
        ? "awaiting_sync"
        : currentStatus?.connection_status === "connected"
          ? "connected"
          : currentStatus?.connection_status === "error"
            ? "error"
            : selectedOperation?.status ?? "pending";
  const statusTone = getStatusTone(selectedStatus);
  const nextAction = getNextAction(selectedStatus, !!selectedOperation?.isProvisioned);
  const NextActionIcon = nextAction.icon;

  const filterOptions: Array<{ value: StatusFilter; label: string; count?: number }> = [
    { value: "all", label: "Todos", count: operations.length },
    { value: "pending", label: "Pendentes", count: counts?.pending || 0 },
    { value: "ready_for_qr", label: "Prontos", count: counts?.readyForQr || 0 },
    { value: "pending_qr", label: "QR pendente", count: counts?.qrPending || 0 },
    { value: "awaiting_sync", label: "Sincronizando", count: counts?.syncing || 0 },
    { value: "connected", label: "Conectados", count: counts?.connected || 0 },
    { value: "error", label: "Com erro", count: counts?.error || 0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp API"
        description="Organize a operação por restaurante, entenda qual webhook usar e acompanhe a ativação de cada instância com mais clareza."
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

      <SuperAdminSurface
        title="Central operacional"
        description="A tela foi reorganizada para guiar a operação em ordem natural: selecionar a unidade, provisionar, gerar QR e acompanhar a conexão."
        action={<SuperAdminStatusBadge label={`${counts?.pending || 0} pendências prioritárias`} tone={(counts?.pending || 0) > 0 ? "warning" : "success"} />}
      >
        <div className="grid gap-4 lg:grid-cols-3">
          <HighlightPanel
            icon={<AlertTriangle className="h-4 w-4" />}
            title="Fila de ação"
            description="Pendentes e erros aparecem primeiro para reduzir retrabalho e acelerar o onboarding das unidades."
          />
          <HighlightPanel
            icon={<QrCode className="h-4 w-4" />}
            title="Próximo passo visível"
            description="Cada restaurante mostra claramente em que etapa está: provisionamento, QR, sincronização ou conexão."
          />
          <HighlightPanel
            icon={<ShieldCheck className="h-4 w-4" />}
            title="Contexto por unidade"
            description="Credenciais, webhook, QR e eventos ficam agrupados no mesmo detalhe, sem misturar contas ou perfis logados."
          />
        </div>
      </SuperAdminSurface>

      <div className="grid gap-6 xl:grid-cols-[360px,minmax(0,1fr)]">
        <div className="space-y-6 xl:sticky xl:top-4 xl:self-start">
          <SuperAdminSurface
            title="Restaurantes"
            description="Busque, filtre e selecione a próxima unidade a ser tratada."
            action={<SuperAdminStatusBadge label={`${filteredOperations.length} visíveis`} tone="muted" />}
          >
            <div className="space-y-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por restaurante, slug ou número" className="pl-9" />
              </div>

              <div className="flex flex-wrap gap-2">
                {filterOptions.map((option) => (
                  <FilterChip
                    key={option.value}
                    active={statusFilter === option.value}
                    label={option.label}
                    count={option.count}
                    onClick={() => setStatusFilter(option.value)}
                  />
                ))}
              </div>

              {operationsQuery.isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-28 w-full rounded-xl" />)}
                </div>
              ) : filteredOperations.length === 0 ? (
                <SuperAdminEmptyState title="Nenhum restaurante encontrado" description="Ajuste a busca ou os filtros para localizar a unidade desejada." />
              ) : (
                <div className="space-y-3">
                  {filteredOperations.map((operation) => {
                    const StatusIcon = getStatusIcon(operation.status);
                    const isSelected = selectedRestaurantId === operation.restaurant_id;
                    return (
                      <button
                        key={operation.restaurant_id}
                        type="button"
                        onClick={() => setSelectedRestaurantId(operation.restaurant_id)}
                        className={cn(
                          "w-full rounded-xl border px-4 py-4 text-left transition-all",
                          isSelected
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-border bg-card hover:border-primary/30 hover:bg-muted/15",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold text-foreground">{operation.restaurant_name}</p>
                              <SuperAdminStatusBadge label={operation.statusLabel} tone={getStatusTone(operation.status)} />
                              <SuperAdminStatusBadge label={operation.restaurant_active ? "Ativo" : "Inativo"} tone={operation.restaurant_active ? "success" : "muted"} />
                            </div>

                            <div className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                              <span className="truncate">/{operation.restaurant_slug || "sem-slug"}</span>
                              <span className="truncate">{operation.display_phone_number || operation.connected_phone || "Sem número conectado"}</span>
                            </div>

                            <p className="text-xs leading-relaxed text-muted-foreground">{getStatusDescription(operation.status)}</p>
                          </div>

                          <div className="flex flex-col items-end gap-3">
                            <div className="rounded-lg border border-border bg-background p-2 text-muted-foreground">
                              <StatusIcon className="h-4 w-4" />
                            </div>
                            <ChevronRight className={cn("h-4 w-4 text-muted-foreground transition-transform", isSelected && "translate-x-0.5 text-primary")} />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </SuperAdminSurface>
        </div>

        <div className="space-y-6">
          {!selectedOperation ? (
            <SuperAdminEmptyState title="Selecione um restaurante" description="Escolha uma unidade para visualizar detalhes, salvar credenciais e operar o QR." />
          ) : (
            <>
              <SuperAdminSurface
                title={selectedOperation.restaurant_name}
                description="Painel único da unidade com contexto operacional, próxima ação e reflexo imediato no admin do restaurante."
                action={<SuperAdminStatusBadge label={selectedOperation.statusLabel} tone={statusTone} />}
              >
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr),minmax(320px,0.9fr)]">
                  <div className="grid gap-4 md:grid-cols-2">
                    <InfoTile label="Slug" value={selectedOperation.restaurant_slug || "Sem slug"} />
                    <InfoTile label="Canal" value="Z-API" />
                    <InfoTile label="Última atualização" value={formatDateTime(selectedOperation.lastUpdatedAt)} />
                    <InfoTile label="Painel admin" value={getAdminReadinessCopy(selectedOperation.isProvisioned, selectedOperation.status)} />
                  </div>

                  <div className="rounded-xl border border-border bg-muted/15 p-4">
                    <div className="flex items-start gap-3">
                      <div className="rounded-lg border border-border bg-background p-2 text-primary">
                        <NextActionIcon className={cn("h-4 w-4", selectedStatus === "awaiting_sync" && "animate-spin")} />
                      </div>
                      <div className="space-y-1">
                        <p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Próxima ação</p>
                        <p className="text-sm font-semibold text-foreground">{nextAction.title}</p>
                        <p className="text-sm leading-relaxed text-muted-foreground">{nextAction.description}</p>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-2">
                      <WorkflowStep label="Provisionamento" active={selectedOperation.isProvisioned} current={selectedStatus === "pending"} />
                      <WorkflowStep label="QR liberado" active={selectedStatus !== "pending" && selectedStatus !== "error"} current={selectedStatus === "ready_for_qr" || selectedStatus === "pending_qr"} />
                      <WorkflowStep label="Sincronização" active={selectedStatus === "awaiting_sync" || selectedStatus === "connected"} current={selectedStatus === "awaiting_sync"} />
                      <WorkflowStep label="Sessão conectada" active={selectedStatus === "connected"} current={selectedStatus === "connected"} />
                    </div>
                  </div>
                </div>
              </SuperAdminSurface>

              <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.08fr),380px]">
                <SuperAdminSurface title="Provisionar instância" description="Preencha os dados desta unidade e salve para liberar o fluxo de QR no painel administrativo do restaurante.">
                  <div className="space-y-6">
                    <div className="grid gap-4 lg:grid-cols-3">
                      <CredentialField
                        label="Instance ID"
                        helper="Identificador exclusivo desta unidade"
                        value={form.instance_id}
                        visible={visibleSecrets.instance_id}
                        onToggle={() => toggleSecret("instance_id")}
                        onChange={(value) => setForm((prev) => ({ ...prev, instance_id: value }))}
                      />
                      <CredentialField
                        label="Client-Token"
                        helper="Token da conta principal, normalmente compartilhado"
                        value={form.client_token}
                        visible={visibleSecrets.client_token}
                        onToggle={() => toggleSecret("client_token")}
                        onChange={(value) => setForm((prev) => ({ ...prev, client_token: value }))}
                      />
                      <CredentialField
                        label="Token da instância"
                        helper="Segredo exclusivo desta instância"
                        value={form.token}
                        visible={visibleSecrets.token}
                        onToggle={() => toggleSecret("token")}
                        onChange={(value) => setForm((prev) => ({ ...prev, token: value }))}
                      />
                    </div>

                    <div className="rounded-xl border border-border bg-muted/10 p-4">
                      <div className="mb-4 flex items-start gap-3">
                        <div className="rounded-lg border border-border bg-background p-2 text-primary">
                          <Smartphone className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">Número operacional da instância</p>
                          <p className="text-sm text-muted-foreground">Esses campos ajudam a identificar a unidade correta durante o provisionamento e suporte.</p>
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-3">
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
                    </div>

                    <div className="grid gap-3 xl:grid-cols-2">
                      {!integrationConfigured ? (
                        <Alert>
                          <AlertTriangle className="h-4 w-4" />
                          <AlertTitle>Provisionamento pendente</AlertTitle>
                          <AlertDescription>
                            Salve as credenciais desta unidade para liberar automaticamente o QR no painel administrativo do restaurante.
                          </AlertDescription>
                        </Alert>
                      ) : (
                        <Alert>
                          <CheckCircle2 className="h-4 w-4" />
                          <AlertTitle>Unidade pronta para ativação</AlertTitle>
                          <AlertDescription>
                            As credenciais já estão salvas. Agora você pode validar a instância, gerar o QR e acompanhar a conexão.
                          </AlertDescription>
                        </Alert>
                      )}

                      {currentStatus?.last_error && !currentStatus?.connected && resolvedSessionState !== "disconnected_but_provisioned" ? (
                        <Alert variant="destructive">
                          <AlertTriangle className="h-4 w-4" />
                          <AlertTitle>Último erro do provedor</AlertTitle>
                          <AlertDescription>{currentStatus.last_error}</AlertDescription>
                        </Alert>
                      ) : resolvedSessionState === "disconnected_but_provisioned" ? (
                        <Alert>
                          <ShieldCheck className="h-4 w-4" />
                          <AlertTitle>Sessão encerrada fora do painel</AlertTitle>
                          <AlertDescription>
                            A instância continua provisionada. O próximo passo operacional é gerar um novo QR para reconectar a unidade.
                          </AlertDescription>
                        </Alert>
                      ) : (
                        <Alert>
                          <ShieldCheck className="h-4 w-4" />
                          <AlertTitle>Saúde da operação</AlertTitle>
                          <AlertDescription>{getHealthLabel(selectedStatus)} · revise webhook e diagnóstico sempre que houver troca de sessão.</AlertDescription>
                        </Alert>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-3 border-t border-border pt-2">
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
                  </div>
                </SuperAdminSurface>

                <div className="space-y-6">
                  <SuperAdminSurface title="Resumo da unidade" description="Leitura rápida do estado atual e do que já está habilitado para o restaurante.">
                    <div className="space-y-3">
                      <StatusRow label="Status da unidade" value={getLiveStatusLabel(selectedStatus)} />
                      <StatusRow label="Instância provisionada" value={selectedOperation.isProvisioned ? "Sim" : "Não"} />
                      <StatusRow label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} />
                      <StatusRow label="Último sync" value={formatDateTime(selectedOperation.lastSyncedAt)} />
                      <StatusRow label="Modelo de webhook" value={getWebhookModeLabel(webhookMode)} />
                      <StatusRow label="Status do webhook" value={webhookStatus.label} />
                      <StatusRow label="Webhook salvo" value={savedWebhook || "Ainda não salvo"} />
                    </div>
                  </SuperAdminSurface>

                  <SuperAdminSurface title="QR e sessão" description="A instância é individual por restaurante e o QR refletirá automaticamente no painel admin da unidade.">
                    {qrCodeSrc ? (
                      <div className="space-y-4">
                        <div className="mx-auto w-full max-w-[240px] rounded-xl border border-border bg-background p-4">
                          <img src={qrCodeSrc} alt="QR Code técnico da integração" className="h-full w-full" />
                        </div>
                        <div className="rounded-lg border border-border bg-muted/15 px-4 py-3 text-sm text-muted-foreground">
                          Assim que este QR for lido, a unidade entra em sincronização e passa a refletir o status também no painel administrativo dela.
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-border bg-muted/10 p-8 text-center text-sm text-muted-foreground">
                        Nenhum QR disponível no momento. Salve as credenciais e use a ação de gerar QR quando a unidade estiver pronta para ativação.
                      </div>
                    )}
                  </SuperAdminSurface>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr),360px]">
                <SuperAdminSurface title="Webhook e diagnóstico" description="Aqui fica claro se a URL é compartilhada entre instâncias ou se esta unidade precisa de configuração própria.">
                  <div className="space-y-4">
                    <Alert>
                      <Webhook className="h-4 w-4" />
                      <AlertTitle>{getWebhookModeLabel(webhookMode)}</AlertTitle>
                      <AlertDescription>
                        {webhookExplanation}
                      </AlertDescription>
                    </Alert>

                    <Alert>
                      <ShieldCheck className="h-4 w-4" />
                      <AlertTitle>Esse número precisa de webhook próprio?</AlertTitle>
                      <AlertDescription>
                        {webhookMode === "shared"
                          ? "Não. A URL recomendada é a mesma para as instâncias e o roteamento acontece pelo Provider Instance ID de cada unidade."
                          : "Sim. Esta arquitetura permite URL específica por instância; valide e aplique a URL recomendada para esta unidade."}
                      </AlertDescription>
                    </Alert>

                    <div className="grid gap-4 md:grid-cols-2">
                      <InfoTile label="Webhook recomendado" value={recommendedWebhook || "Indisponível no momento"} />
                      <InfoTile label="Webhook salvo nesta unidade" value={savedWebhook || "Nenhum webhook salvo"} />
                      <InfoTile label="Provider Instance ID" value={resolvedIntegration?.provider_instance_id || "—"} />
                      <InfoTile label="Status da configuração" value={webhookStatus.label} />
                    </div>

                    <div className="rounded-xl border border-border bg-muted/10 p-4">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-2">
                          <p className="text-sm font-medium text-foreground">Qual URL devo cadastrar na Z-API?</p>
                          <p className="text-sm text-muted-foreground">
                            Use o webhook recomendado abaixo como referência operacional. Se a unidade já tiver uma URL diferente, o painel mostra isso para revisão.
                          </p>
                          <SuperAdminStatusBadge label={webhookStatus.label} tone={webhookStatus.tone} />
                          <p className="text-xs text-muted-foreground">{webhookStatus.description}</p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                          <Button type="button" variant="outline" onClick={() => copyWebhook(recommendedWebhook)} disabled={!recommendedWebhook}>
                            <Copy className="h-4 w-4" />
                            Copiar webhook
                          </Button>
                          <Button type="button" variant="outline" onClick={applyRecommendedWebhook} disabled={!recommendedWebhook || saveConfig.isPending}>
                            <Webhook className="h-4 w-4" />
                            Usar webhook padrão nesta unidade
                          </Button>
                        </div>
                      </div>

                      {configQuery.data?.setup_steps?.length ? (
                        <div className="mt-4 space-y-2 border-t border-border pt-4">
                          <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Passos operacionais</p>
                          <ul className="space-y-2 text-sm text-muted-foreground">
                            {configQuery.data.setup_steps.map((step) => (
                              <li key={step} className="flex gap-2">
                                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary" />
                                <span>{step}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>

                    <Collapsible className="rounded-xl border border-border bg-card px-4 py-3">
                      <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 text-left">
                        <div>
                          <p className="font-medium text-foreground">Diagnóstico bruto da instância</p>
                          <p className="text-sm text-muted-foreground">Expanda para revisar o retorno técnico da validação.</p>
                        </div>
                        <Button type="button" variant="outline" size="sm">Ver detalhes</Button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-4">
                        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/20 p-3 text-xs text-foreground">{compactJson(instanceDiagnostics)}</pre>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                </SuperAdminSurface>

                <SuperAdminSurface title="Atividade recente" description="Últimos registros da unidade selecionada para diagnóstico e acompanhamento operacional.">
                  <div className="space-y-3">
                    {selectedEvents.map((event) => (
                      <div key={event.id} className="rounded-xl border border-border bg-card px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-sm font-medium text-foreground">{event.summary || event.status || "Evento"}</p>
                            <p className="text-xs text-muted-foreground">{formatDateTime(event.created_at)} · {event.direction || "—"}</p>
                            <p className="text-xs text-muted-foreground">{event.phone || "Sem número associado"}</p>
                          </div>
                          <SuperAdminStatusBadge label={event.status || "Sem status"} tone={event.error_message ? "danger" : "muted"} />
                        </div>
                      </div>
                    ))}
                    {selectedEvents.length === 0 && (
                      <div className="rounded-xl border border-dashed border-border bg-muted/10 p-6 text-sm text-muted-foreground">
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

function FilterChip({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <Button type="button" variant={active ? "default" : "outline"} size="sm" onClick={onClick} className="gap-2 rounded-full">
      <span>{label}</span>
      <span className="rounded-full border border-current/15 px-2 py-0.5 text-[11px] leading-none">{count ?? 0}</span>
    </Button>
  );
}

function HighlightPanel({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="rounded-xl border border-border bg-muted/15 p-4">
      <div className="flex items-start gap-3">
        <div className="rounded-lg border border-border bg-background p-2 text-primary">{icon}</div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
        </div>
      </div>
    </div>
  );
}

function WorkflowStep({ label, active, current }: { label: string; active: boolean; current?: boolean }) {
  return (
    <div className={cn(
      "flex items-center gap-3 rounded-lg border px-3 py-2 text-sm",
      active ? "border-primary/30 bg-primary/5 text-foreground" : "border-border bg-background text-muted-foreground",
    )}>
      <div className={cn(
        "flex h-6 w-6 items-center justify-center rounded-full border",
        active ? "border-primary/30 bg-primary/10 text-primary" : "border-border bg-muted/40 text-muted-foreground",
      )}>
        {active ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ArrowRight className="h-3.5 w-3.5" />}
      </div>
      <span className="flex-1">{label}</span>
      {current ? <span className="text-xs font-medium text-primary">Agora</span> : null}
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
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Label>{label}</Label>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{helper}</p>
        </div>
        <Button type="button" size="icon" variant="ghost" onClick={onToggle} aria-label={visible ? `Ocultar ${label}` : `Mostrar ${label}`}>
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </Button>
      </div>
      <Input
        value={visible ? value : maskSecret(value)}
        readOnly={!visible}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
      />
      {!visible && value ? <p className="text-[11px] text-muted-foreground">Mostre o campo para editar o valor real.</p> : null}
    </div>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-4">
      <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-sm font-medium leading-relaxed text-foreground">{value}</p>
    </div>
  );
}

function StatusRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-3">
      <span className="text-xs uppercase tracking-[0.12em] text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-right text-foreground">{value}</span>
    </div>
  );
}
