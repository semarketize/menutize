import { useEffect, useMemo, useState } from "react";
import { buildWhatsAppQrDataUrl } from "@/lib/whatsapp-qr";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCheck,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Globe,
  QrCode,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Smartphone,
  Unplug,
  Webhook,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSuperRestaurants, useSuperWhatsAppOperations } from "@/hooks/useSuperAdmin";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const defaultForm = {
  instance_id: "",
  client_token: "",
  token: "",
  country_code: "55",
  area_code: "",
  local_number: "",
};

type SecretFieldKey = "instance_id" | "client_token" | "token";
type EventSourceFilter = "all" | "provider" | "conversation";
type DirectionFilter = "all" | "inbound" | "outbound";

function normalizeDigits(value: string) {
  return value.replace(/\D/g, "");
}

function looksLikeUrl(value: string) {
  return /^https?:\/\//i.test(value.trim());
}

function isInvalidCredentialValue(value: string) {
  const trimmed = value.trim();
  return !trimmed || looksLikeUrl(trimmed) || trimmed.includes("/instances/") || trimmed.includes("/send-text");
}

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR");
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
    return stringified.length > 700 ? `${stringified.slice(0, 700)}...` : stringified;
  } catch {
    return "—";
  }
}

function getDiagnosticConnectionMeta(instanceDiagnostics: any) {
  const status = instanceDiagnostics?.status ?? {};
  const device = instanceDiagnostics?.device ?? {};

  const connected = !!status?.connected;
  const smartphoneConnected = !!status?.smartphoneConnected;
  const sessionActive = !!(
    device?.connected ||
    device?.isConnected ||
    device?.session ||
    device?.sessionActive ||
    device?.phoneConnected
  );

  return { connected, smartphoneConnected, sessionActive };
}

function getStatusLabel(status: any, isConfigured: boolean) {
  if (status?.connected) return "Conectado";
  if (status?.connection_status === "pending_qr") return "QR pendente";
  if (status?.connection_status === "awaiting_sync") return "Aguardando sincronização";
  if (status?.connection_status === "error") return "Erro";
  if (isConfigured) return "Configurado, aguardando ação";
  return "Não configurado";
}

export default function SuperWhatsAppAnalysis() {
  const { isSuperAdmin, loading } = useAuth();
  const { data: restaurants, isLoading: restaurantsLoading } = useSuperRestaurants();
  const operationsQuery = useSuperWhatsAppOperations();
  const queryClient = useQueryClient();

  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>("");
  const [form, setForm] = useState(defaultForm);
  const [instanceDiagnostics, setInstanceDiagnostics] = useState<any | null>(null);
  const [visibleSecrets, setVisibleSecrets] = useState<Record<SecretFieldKey, boolean>>({
    instance_id: false,
    client_token: false,
    token: false,
  });
  const [eventSourceFilter, setEventSourceFilter] = useState<EventSourceFilter>("all");
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>("all");
  const [eventStatusFilter, setEventStatusFilter] = useState<string>("all");

  useEffect(() => {
    if (!selectedRestaurantId && restaurants?.length) {
      setSelectedRestaurantId(restaurants[0].id);
    }
  }, [restaurants, selectedRestaurantId]);

  const selectedRestaurant = useMemo(
    () => (restaurants || []).find((restaurant) => restaurant.id === selectedRestaurantId) ?? null,
    [restaurants, selectedRestaurantId],
  );

  const selectedIntegration = useMemo(
    () => (operationsQuery.data?.integrations || []).find((integration) => integration.restaurant_id === selectedRestaurantId) ?? null,
    [operationsQuery.data?.integrations, selectedRestaurantId],
  );

  useEffect(() => {
    if (!selectedRestaurantId) return;
    setForm({
      instance_id: selectedIntegration?.provider_instance_id || "",
      client_token: selectedIntegration?.provider_client_token || "",
      token: selectedIntegration?.provider_token || "",
      country_code: selectedIntegration?.country_code || "55",
      area_code: selectedIntegration?.area_code || "",
      local_number: selectedIntegration?.local_number || "",
    });
  }, [selectedIntegration, selectedRestaurantId]);

  useEffect(() => {
    setInstanceDiagnostics(null);
  }, [selectedRestaurantId]);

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
  const resolvedIntegration = currentStatus?.integration ?? selectedIntegration ?? null;
  const isConfigured = !!(
    resolvedIntegration?.provider_instance_id &&
    resolvedIntegration?.provider_client_token &&
    resolvedIntegration?.provider_token
  );
  const qrCode = currentStatus?.qr_code_data_url || buildWhatsAppQrDataUrl(currentStatus?.qr_code_base64_raw) || buildWhatsAppQrDataUrl(currentStatus?.qr_code_base64) || buildWhatsAppQrDataUrl(resolvedIntegration?.qr_code_base64) || null;

  const saveConfig = useMutation({
    mutationFn: async () => {
      if (!selectedRestaurantId) throw new Error("Selecione um restaurante.");
      if (!form.instance_id || !form.client_token || !form.token) {
        throw new Error("Preencha Instance ID, Client-Token e Token da instância.");
      }
      if (isInvalidCredentialValue(form.client_token)) {
        throw new Error("O Client-Token deve ser somente o token da Z-API, não a URL da API ou endpoint de envio.");
      }

      const payload = {
        restaurant_id: selectedRestaurantId,
        provider: "zapi",
        provider_instance_id: form.instance_id.trim(),
        provider_client_token: form.client_token.trim(),
        provider_token: form.token.trim(),
        country_code: normalizeDigits(form.country_code) || "55",
        area_code: normalizeDigits(form.area_code) || null,
        local_number: normalizeDigits(form.local_number) || null,
        connected_phone: null,
        display_phone_number: null,
        business_name: selectedRestaurant?.name || resolvedIntegration?.business_name || null,
        access_token: form.token.trim(),
        phone_number_id: form.instance_id.trim(),
        waba_id: form.instance_id.trim(),
        connection_status: resolvedIntegration?.connection_status || "disconnected",
        status: resolvedIntegration?.status || "disconnected",
        qr_code_url: resolvedIntegration?.qr_code_url || null,
        qr_code_base64: resolvedIntegration?.qr_code_base64 || null,
        last_error: null,
      };

      if (selectedIntegration) {
        const { error } = await supabase
          .from("whatsapp_integrations")
          .update(payload)
          .eq("restaurant_id", selectedRestaurantId);
        if (error) throw error;
        return;
      }

      const { error } = await supabase.from("whatsapp_integrations").insert(payload);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Credenciais salvas.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-operations"] }),
        queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] }),
      ]);
    },
    onError: (error: any) => toast.error(error?.message || "Não foi possível salvar a integração."),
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
    onSuccess: async (data: any) => {
      toast.success(data?.connected ? "Instância já conectada." : "QR solicitado com sucesso.");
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
      await statusQuery.refetch();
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

  const configuredRestaurants = operationsQuery.data?.configuredRestaurants || [];
  const providerCounts = operationsQuery.data?.counts;
  const recentEvents = operationsQuery.data?.recentEvents || [];
  const availableStatuses = Array.from(new Set(recentEvents.map((event) => event.status).filter(Boolean)));

  const filteredEvents = useMemo(() => {
    return recentEvents.filter((event) => {
      const matchesRestaurant = !selectedRestaurantId || event.restaurant_id === selectedRestaurantId;
      const matchesSource = eventSourceFilter === "all" || event.source === eventSourceFilter;
      const matchesDirection = directionFilter === "all" || event.direction === directionFilter;
      const matchesStatus = eventStatusFilter === "all" || event.status === eventStatusFilter;
      return matchesRestaurant && matchesSource && matchesDirection && matchesStatus;
    });
  }, [directionFilter, eventSourceFilter, eventStatusFilter, recentEvents, selectedRestaurantId]);

  const overviewMetrics = [
    { label: "Restaurantes configurados", value: String(configuredRestaurants.length), highlight: "default" as const },
    { label: "Canais Meta", value: String(providerCounts?.meta || 0), highlight: "secondary" as const },
    { label: "Canais Z-API", value: String(providerCounts?.zapi || 0), highlight: "secondary" as const },
    {
      label: "Conexão do selecionado",
      value: currentStatus?.connected ? "Ativa" : "Inativa",
      highlight: currentStatus?.connected ? "default" as const : "secondary" as const,
    },
    {
      label: "Último sync",
      value: formatDateTime(resolvedIntegration?.last_synced_at),
      highlight: "outline" as const,
    },
    {
      label: "Webhook salvo",
      value: resolvedIntegration?.webhook_url ? "Sim" : "Não",
      highlight: resolvedIntegration?.webhook_url ? "default" as const : "secondary" as const,
    },
  ];

  const diagnosticMeta = instanceDiagnostics ? getDiagnosticConnectionMeta(instanceDiagnostics) : null;
  const validatedConnectedPhone = currentStatus?.connected
    ? currentStatus?.display_phone_number
      || currentStatus?.connected_phone
      || resolvedIntegration?.display_phone_number
      || resolvedIntegration?.connected_phone
      || null
    : null;

  const copyValue = async (value?: string | null, label?: string) => {
    if (!value) {
      toast.error("Nada para copiar.");
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label || "Valor"} copiado.`);
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const toggleSecret = (key: SecretFieldKey) => {
    setVisibleSecrets((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (!loading && !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>Somente superadministradores podem visualizar esta área técnica.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold text-foreground">API WhatsApp</h1>
        <p className="text-muted-foreground">
          Painel técnico centralizado para separar canal oficial da Meta e canal por QR da Z-API, com estados claros por restaurante.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-primary" />
            <CardTitle>Operação técnica</CardTitle>
          </div>
          <CardDescription>Selecione um restaurante e administre toda a integração por aqui.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr),minmax(320px,0.8fr)]">
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Restaurante</Label>
                  <Select value={selectedRestaurantId} onValueChange={setSelectedRestaurantId}>
                    <SelectTrigger>
                      <SelectValue placeholder={restaurantsLoading ? "Carregando restaurantes..." : "Selecione um restaurante"} />
                    </SelectTrigger>
                    <SelectContent>
                      {(restaurants || []).map((restaurant) => (
                        <SelectItem key={restaurant.id} value={restaurant.id}>{restaurant.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Status técnico</Label>
                  <div className="flex h-10 items-center rounded-md border border-border bg-muted/20 px-3 text-sm text-foreground">
                    {getStatusLabel(currentStatus, isConfigured)}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-4">
                {overviewMetrics.map((metric) => (
                  <div key={metric.label} className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">{metric.label}</p>
                    <div className="mt-2 flex items-center gap-2">
                      <Badge variant={metric.highlight}>{metric.value}</Badge>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending || !selectedRestaurantId}>
                  {saveConfig.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Provisionar / salvar instância
                </Button>
                <Button variant="outline" onClick={() => generateQr.mutate()} disabled={generateQr.isPending || !isConfigured}>
                  {generateQr.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
                  Gerar QR
                </Button>
                <Button variant="outline" onClick={() => statusQuery.refetch()} disabled={statusQuery.isFetching || !selectedRestaurantId}>
                  <RefreshCw className={`h-4 w-4 ${statusQuery.isFetching ? "animate-spin" : ""}`} />
                  Atualizar status
                </Button>
                <Button variant="outline" onClick={() => validateInstance.mutate()} disabled={validateInstance.isPending || !isConfigured}>
                  <CheckCheck className={`h-4 w-4 ${validateInstance.isPending ? "animate-pulse" : ""}`} />
                  Validar instância
                </Button>
                <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending || !isConfigured}>
                  <Unplug className="h-4 w-4" />
                  Desconectar
                </Button>
              </div>

              {!isConfigured && selectedRestaurantId && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Canal por QR ainda não provisionado</AlertTitle>
                  <AlertDescription>Cadastre Instance ID, Client-Token e Token quando este restaurante for operar via Z-API. Se a escolha for Meta oficial, use o fluxo do painel do restaurante.</AlertDescription>
                </Alert>
              )}

              {!!currentStatus?.last_error && !currentStatus?.connected && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Último erro real</AlertTitle>
                  <AlertDescription>{currentStatus.last_error}</AlertDescription>
                </Alert>
              )}

              {!!currentStatus?.info_message && currentStatus?.connected && (
                <Alert>
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertTitle>Status confirmado</AlertTitle>
                  <AlertDescription>{currentStatus.info_message}</AlertDescription>
                </Alert>
              )}

              {disconnect.isError && disconnect.error instanceof Error && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Falha ao desconectar</AlertTitle>
                  <AlertDescription>{disconnect.error.message}</AlertDescription>
                </Alert>
              )}
            </div>

            <div className="space-y-4 rounded-lg border border-border bg-muted/10 p-4">
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Monitoramento rápido</p>
                <p className="text-sm text-muted-foreground">Resumo visual da instância e do aparelho conectado.</p>
              </div>

              {qrCode ? (
                <div className="space-y-3">
                  <div className="mx-auto w-full max-w-[240px] rounded-md border border-border bg-background p-3">
                    <img src={qrCode} alt="QR Code técnico da integração" className="h-full w-full" />
                  </div>
                  <p className="text-xs text-muted-foreground">Use este QR apenas quando a instância ainda não estiver conectada.</p>
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-border bg-background p-8 text-center text-sm text-muted-foreground">
                  Nenhum QR disponível no momento.
                </div>
              )}

              <div className="grid gap-3">
                <StatusLine label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} />
                <StatusLine label="Provider" value={resolvedIntegration?.provider || "zapi"} />
                <StatusLine label="Conectado em" value={formatDateTime(resolvedIntegration?.connected_at)} />
                <StatusLine label="Último status" value={formatDateTime(resolvedIntegration?.last_status_at)} />
              </div>

              {diagnosticMeta && (
                <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-1">
                  <StatusPill label="Instância" active={diagnosticMeta.connected} />
                  <StatusPill label="Smartphone" active={diagnosticMeta.smartphoneConnected} />
                  <StatusPill label="Sessão" active={diagnosticMeta.sessionActive} />
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Visão geral</TabsTrigger>
          <TabsTrigger value="credentials">Credenciais da API</TabsTrigger>
          <TabsTrigger value="webhook">Webhook</TabsTrigger>
          <TabsTrigger value="events">Eventos recebidos</TabsTrigger>
          <TabsTrigger value="restaurants">Restaurantes configurados</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr),360px]">
            <div className="rounded-lg border border-border bg-background p-6">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Resumo operacional</h2>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <StatusLine label="Restaurante selecionado" value={selectedRestaurant?.name || "—"} />
                <StatusLine label="Slug" value={selectedRestaurant?.slug || "—"} />
                <StatusLine label="Conexão atual" value={getStatusLabel(currentStatus, isConfigured)} />
                <StatusLine label="Provider" value={resolvedIntegration?.provider || "zapi"} />
                <StatusLine label="Número exibido" value={validatedConnectedPhone || "Ainda não validado"} />
                <StatusLine label="Webhook salvo" value={resolvedIntegration?.webhook_url || "Não configurado"} />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background p-6">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Diagnóstico da instância</h2>
              </div>
              {instanceDiagnostics ? (
                <div className="mt-4 space-y-4">
                  <div className="grid gap-3">
                    <StatusPill label="Conectado" active={diagnosticMeta?.connected ?? false} />
                    <StatusPill label="Celular conectado" active={diagnosticMeta?.smartphoneConnected ?? false} />
                    <StatusPill label="Sessão ativa" active={diagnosticMeta?.sessionActive ?? false} />
                  </div>
                  <Separator />
                  <div className="space-y-3 text-sm">
                    <div>
                      <p className="text-xs text-muted-foreground">Status bruto</p>
                      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/20 p-3 text-xs text-foreground">{compactJson(instanceDiagnostics.status)}</pre>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Device bruto</p>
                      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words rounded-md border border-border bg-muted/20 p-3 text-xs text-foreground">{compactJson(instanceDiagnostics.device)}</pre>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">Clique em “Validar instância” para carregar o diagnóstico técnico estruturado.</p>
              )}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="credentials" className="space-y-6">
          <section className="rounded-lg border border-border bg-background p-6">
            <div className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold text-foreground">Credenciais e identificadores</h2>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Os segredos ficam mascarados por padrão e podem ser copiados individualmente.</p>

            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <CredentialField
                label="Instance ID"
                fieldKey="instance_id"
                value={form.instance_id}
                visible={visibleSecrets.instance_id}
                onToggle={() => toggleSecret("instance_id")}
                onCopy={() => copyValue(form.instance_id, "Instance ID")}
                onChange={(value) => setForm((prev) => ({ ...prev, instance_id: value }))}
              />
              <CredentialField
                label="Client-Token"
                fieldKey="client_token"
                value={form.client_token}
                visible={visibleSecrets.client_token}
                onToggle={() => toggleSecret("client_token")}
                onCopy={() => copyValue(form.client_token, "Client-Token")}
                onChange={(value) => setForm((prev) => ({ ...prev, client_token: value }))}
              />
              <CredentialField
                label="Token da instância"
                fieldKey="token"
                value={form.token}
                visible={visibleSecrets.token}
                onToggle={() => toggleSecret("token")}
                onCopy={() => copyValue(form.token, "Token")}
                onChange={(value) => setForm((prev) => ({ ...prev, token: value }))}
              />

              <div className="grid gap-4 rounded-md border border-border bg-muted/10 p-4 md:grid-cols-3 lg:col-span-2">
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

            <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <InfoBlock label="access_token" value={resolvedIntegration?.access_token} masked />
              <InfoBlock label="phone_number_id" value={resolvedIntegration?.phone_number_id} />
              <InfoBlock label="waba_id" value={resolvedIntegration?.waba_id} />
              <InfoBlock label="connected_phone" value={validatedConnectedPhone} />
              <InfoBlock label="display_phone_number" value={validatedConnectedPhone} />
              <InfoBlock label="connected_at" value={formatDateTime(resolvedIntegration?.connected_at)} />
              <InfoBlock label="last_status_at" value={formatDateTime(resolvedIntegration?.last_status_at)} />
              <InfoBlock label="last_synced_at" value={formatDateTime(resolvedIntegration?.last_synced_at)} />
              <InfoBlock label="connection_status" value={resolvedIntegration?.connection_status || "—"} />
            </div>
          </section>
        </TabsContent>

        <TabsContent value="webhook" className="space-y-6">
          <section className="grid gap-6 xl:grid-cols-[minmax(0,1fr),360px]">
            <div className="rounded-lg border border-border bg-background p-6">
              <div className="flex items-center gap-2">
                <Webhook className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Configuração de webhook</h2>
              </div>
              <div className="mt-4 space-y-4">
                <StatusLine label="Webhook salvo" value={resolvedIntegration?.webhook_url || "Nenhuma URL salva"} />
                <StatusLine label="Provider" value={resolvedIntegration?.provider || "zapi"} />
                <StatusLine label="Restaurante" value={selectedRestaurant?.name || "—"} />
                <StatusLine label="Integração preparada" value={isConfigured ? "Sim" : "Não"} />
              </div>
              <div className="mt-6 rounded-md border border-border bg-muted/20 p-4 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">O que conferir no provedor</p>
                <ul className="mt-3 list-disc space-y-2 pl-5">
                  <li>A URL deve apontar para o endpoint de webhook salvo nesta integração.</li>
                  <li>O restaurante precisa estar com Instance ID, Client-Token e Token válidos.</li>
                  <li>Se houver instabilidade, atualize o status e rode o diagnóstico antes de gerar novo QR.</li>
                </ul>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-background p-6">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold text-foreground">Indicadores</h2>
              </div>
              <div className="mt-4 grid gap-3">
                <StatusPill label="Webhook salvo" active={!!resolvedIntegration?.webhook_url} />
                <StatusPill label="Credenciais completas" active={isConfigured} />
                <StatusPill label="Ambiente apto para eventos" active={!!resolvedIntegration?.webhook_url && isConfigured} />
              </div>
              <div className="mt-6 rounded-md border border-border bg-muted/20 p-4 text-xs text-muted-foreground">
                Se o campo de webhook estiver vazio, esta área mostra explicitamente que a configuração ainda não está concluída.
              </div>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="events" className="space-y-6">
          <section className="rounded-lg border border-border bg-background p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Últimos eventos técnicos</h2>
                <p className="text-sm text-muted-foreground">Rastro unificado entre logs do provider e mensagens registradas pelo sistema.</p>
              </div>
              <Badge variant="outline">{filteredEvents.length} registros</Badge>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3 xl:grid-cols-4">
              <div className="space-y-2">
                <Label>Origem</Label>
                <Select value={eventSourceFilter} onValueChange={(value: EventSourceFilter) => setEventSourceFilter(value)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    <SelectItem value="provider">Provider</SelectItem>
                    <SelectItem value="conversation">Sistema</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Direção</Label>
                <Select value={directionFilter} onValueChange={(value: DirectionFilter) => setDirectionFilter(value)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    <SelectItem value="inbound">Entrada</SelectItem>
                    <SelectItem value="outbound">Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={eventStatusFilter} onValueChange={setEventStatusFilter}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {availableStatuses.map((status) => (
                      <SelectItem key={status} value={status}>{status}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="mt-6 overflow-hidden rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Restaurante</TableHead>
                    <TableHead>Origem</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Direção</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Mensagem</TableHead>
                    <TableHead>Detalhe técnico</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEvents.length ? filteredEvents.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell>{formatDateTime(event.created_at)}</TableCell>
                      <TableCell>{event.restaurant_name}</TableCell>
                      <TableCell><Badge variant="outline">{event.source === "provider" ? "Provider" : "Sistema"}</Badge></TableCell>
                      <TableCell>{event.phone || "—"}</TableCell>
                      <TableCell>{event.direction || "—"}</TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <Badge variant={event.error_message ? "destructive" : "secondary"}>{event.status || "—"}</Badge>
                          {event.provider_status ? <p className="text-xs text-muted-foreground">{event.provider_status}</p> : null}
                        </div>
                      </TableCell>
                      <TableCell className="max-w-[280px] whitespace-normal text-sm">{event.summary || "—"}</TableCell>
                      <TableCell className="max-w-[320px] whitespace-normal text-xs text-muted-foreground">
                        {event.error_message || event.provider_message_id || compactJson(event.payload_preview)}
                      </TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">Nenhum evento encontrado com os filtros atuais.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
        </TabsContent>

        <TabsContent value="restaurants" className="space-y-6">
          <section className="rounded-lg border border-border bg-background p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Restaurantes configurados</h2>
                <p className="text-sm text-muted-foreground">Clique em qualquer linha para carregar os detalhes técnicos no topo.</p>
              </div>
              <Badge variant="outline">{configuredRestaurants.length} configurados</Badge>
            </div>

            <div className="mt-6 overflow-hidden rounded-md border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurante</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Preparado</TableHead>
                    <TableHead>Conexão</TableHead>
                    <TableHead>Número conectado</TableHead>
                    <TableHead>Último status</TableHead>
                    <TableHead>Último sync</TableHead>
                    <TableHead>Último erro</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {configuredRestaurants.length ? configuredRestaurants.map((integration) => (
                    <TableRow
                      key={integration.id}
                      className="cursor-pointer"
                      data-state={integration.restaurant_id === selectedRestaurantId ? "selected" : undefined}
                      onClick={() => setSelectedRestaurantId(integration.restaurant_id)}
                    >
                      <TableCell>{integration.restaurant_name}</TableCell>
                      <TableCell>{integration.provider || "zapi"}</TableCell>
                      <TableCell><Badge variant={integration.configured ? "default" : "secondary"}>{integration.configured ? "Sim" : "Não"}</Badge></TableCell>
                      <TableCell><Badge variant={integration.connection_status === "connected" ? "default" : "secondary"}>{integration.connection_status || "—"}</Badge></TableCell>
                      <TableCell>{integration.connection_status === "connected" ? integration.display_phone_number || integration.connected_phone || "—" : "Ainda não validado"}</TableCell>
                      <TableCell>{formatDateTime(integration.last_status_at)}</TableCell>
                      <TableCell>{formatDateTime(integration.last_synced_at)}</TableCell>
                      <TableCell className="max-w-[220px] whitespace-normal text-sm text-muted-foreground">{integration.last_error || "—"}</TableCell>
                    </TableRow>
                  )) : (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center text-muted-foreground">Nenhum restaurante configurado ainda.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CredentialField({
  label,
  value,
  visible,
  onToggle,
  onCopy,
  onChange,
}: {
  label: string;
  fieldKey: SecretFieldKey;
  value: string;
  visible: boolean;
  onToggle: () => void;
  onCopy: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="rounded-md border border-border bg-muted/10 p-4">
      <div className="flex items-center justify-between gap-3">
        <Label>{label}</Label>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" onClick={onToggle}>
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCopy}>
            <Copy className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <Input className="mt-3" type={visible ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function InfoBlock({ label, value, masked = false }: { label: string; value?: string | null; masked?: boolean }) {
  return (
    <div className="rounded-md border border-border bg-muted/10 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 break-words text-sm font-medium text-foreground">{masked ? maskSecret(value) : value || "—"}</p>
    </div>
  );
}

function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-border bg-muted/10 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function StatusPill({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-border bg-muted/10 px-4 py-3">
      <span className="text-sm text-foreground">{label}</span>
      <Badge variant={active ? "default" : "secondary"}>{active ? "Ativo" : "Inativo"}</Badge>
    </div>
  );
}