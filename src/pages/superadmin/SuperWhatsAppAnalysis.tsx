import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BadgeDollarSign,
  CheckCheck,
  CheckCircle2,
  QrCode,
  RefreshCw,
  Save,
  Scale,
  Settings2,
  ShieldCheck,
  Smartphone,
  Unplug,
  Zap,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useSuperRestaurants } from "@/hooks/useSuperAdmin";
import { AUTOMACOES_WHATSAPP_API_DOC } from "@/docs/automacoes-whatsapp-api";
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

const pricingAssumptions = {
  officialUtility: 0.05,
  officialMarketing: 0.4,
  twilioUtility: 0.09,
  twilioMarketing: 0.46,
  zapiPlan: 99.99,
};

const defaultForm = {
  instance_id: "",
  client_token: "",
  token: "",
  country_code: "55",
  area_code: "",
  local_number: "",
};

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

export default function SuperWhatsAppAnalysis() {
  const { isSuperAdmin, loading } = useAuth();
  const { data: restaurants, isLoading: restaurantsLoading } = useSuperRestaurants();
  const queryClient = useQueryClient();
  const [monthlyUtilityConversations, setMonthlyUtilityConversations] = useState("900");
  const [monthlyMarketingConversations, setMonthlyMarketingConversations] = useState("500");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>("");
  const [form, setForm] = useState(defaultForm);
  const [instanceDiagnostics, setInstanceDiagnostics] = useState<any | null>(null);

  const integrationsQuery = useQuery({
    queryKey: ["super-whatsapp-integrations"],
    enabled: isSuperAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("whatsapp_integrations").select("*");
      if (error) throw error;
      return data || [];
    },
  });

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
    () => (integrationsQuery.data || []).find((integration) => integration.restaurant_id === selectedRestaurantId) ?? null,
    [integrationsQuery.data, selectedRestaurantId],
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

  const saveConfig = useMutation({
    mutationFn: async () => {
      if (!selectedRestaurantId) throw new Error("Selecione um restaurante.");
      if (!form.instance_id || !form.client_token || !form.token) {
        throw new Error("Preencha Instance ID, Client-Token e Token da instância.");
      }
      if (isInvalidCredentialValue(form.client_token)) {
        throw new Error("O Client-Token deve ser somente o token da Z-API, não a URL da API ou endpoint de envio.");
      }

      const normalizedPhone = [form.country_code, form.area_code, form.local_number]
        .map((part) => normalizeDigits(part))
        .filter(Boolean)
        .join("");

      const payload = {
        restaurant_id: selectedRestaurantId,
        provider: "zapi",
        provider_instance_id: form.instance_id.trim(),
        provider_client_token: form.client_token.trim(),
        provider_token: form.token.trim(),
        country_code: normalizeDigits(form.country_code) || "55",
        area_code: normalizeDigits(form.area_code) || null,
        local_number: normalizeDigits(form.local_number) || null,
        connected_phone: normalizedPhone || selectedIntegration?.connected_phone || null,
        display_phone_number: normalizedPhone || selectedIntegration?.display_phone_number || null,
        business_name: selectedRestaurant?.name || selectedIntegration?.business_name || null,
        access_token: form.token.trim(),
        phone_number_id: form.instance_id.trim(),
        waba_id: form.instance_id.trim(),
        connection_status: selectedIntegration?.connection_status || "disconnected",
        status: selectedIntegration?.status || "disconnected",
        qr_code_url: selectedIntegration?.qr_code_url || null,
        qr_code_base64: selectedIntegration?.qr_code_base64 || null,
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
      toast.success("Credenciais Z-API salvas.");
      await queryClient.invalidateQueries({ queryKey: ["super-whatsapp-integrations"] });
      await queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] });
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
    onSuccess: async () => {
      toast.success("QR solicitado com sucesso.");
      await queryClient.invalidateQueries({ queryKey: ["super-whatsapp-integrations"] });
      await queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] });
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
      await queryClient.invalidateQueries({ queryKey: ["super-whatsapp-integrations"] });
      await queryClient.invalidateQueries({ queryKey: ["super-whatsapp-connection-status", selectedRestaurantId] });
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
      toast.success("Diagnóstico técnico atualizado.");
    },
    onError: (error: any) => {
      setInstanceDiagnostics(null);
      toast.error(error?.message || "Não foi possível validar a instância.");
    },
  });

  const utilityConversations = Number(monthlyUtilityConversations) || 0;
  const marketingConversations = Number(monthlyMarketingConversations) || 0;

  const comparisonRows = useMemo(() => [
    {
      provider: "API oficial",
      badge: "Mais segura",
      tone: "success",
      risk: "Baixo risco estrutural; permanece sujeito a bloqueios de qualidade se houver reclamação, opt-in ruim ou conteúdo inadequado.",
      compliance: "Alta conformidade, dentro da política oficial.",
      ownership: "Usa o número do próprio restaurante com vínculo oficial.",
      setup: "Mais burocrático no início.",
      monthlyEstimate: utilityConversations * pricingAssumptions.officialUtility + marketingConversations * pricingAssumptions.officialMarketing,
      pricing: "Cobrança por conversa. Boa previsibilidade para operação recorrente.",
    },
    {
      provider: "Twilio",
      badge: "Oficial com intermediação",
      tone: "default",
      risk: "Risco próximo ao oficial porque continua em trilha aprovada; o principal trade-off é custo maior e dependência do provedor.",
      compliance: "Alta conformidade, com onboarding mediado.",
      ownership: "Em geral mantém o número do restaurante, sujeito ao onboarding do provedor.",
      setup: "Complexidade intermediária.",
      monthlyEstimate: utilityConversations * pricingAssumptions.twilioUtility + marketingConversations * pricingAssumptions.twilioMarketing,
      pricing: "Normalmente soma fee do provedor + custo oficial do canal.",
    },
    {
      provider: "Z-API",
      badge: "Maior risco",
      tone: "warning",
      risk: "Pode funcionar bem no curto prazo, mas há risco real de desconexão, bloqueio temporário e até perda do número, especialmente com volume alto ou automação agressiva.",
      compliance: "Baixa conformidade, fora da trilha oficial.",
      ownership: "Também usa o número do restaurante, mas por sessão não oficial.",
      setup: "Mais rápida para colocar no ar.",
      monthlyEstimate: pricingAssumptions.zapiPlan,
      pricing: "Custo fixo parece simples, mas não inclui custo operacional de instabilidade e eventual migração.",
    },
  ], [utilityConversations, marketingConversations]);

  const summaryCards = [
    {
      title: "Se a prioridade é estabilidade",
      description: "API oficial continua sendo a rota com menor chance de perder o canal do cliente.",
      icon: ShieldCheck,
      tone: "success",
    },
    {
      title: "Se a prioridade é velocidade sem sair do oficial",
      description: "Twilio entra como ponte prática, mas com custo maior por operação.",
      icon: BadgeDollarSign,
      tone: "default",
    },
    {
      title: "Se a prioridade é imediatismo",
      description: "Z-API acelera o go-live, porém o risco não é teórico e deve ser assumido conscientemente.",
      icon: AlertTriangle,
      tone: "warning",
    },
  ];

  if (!loading && !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>
              Somente superadministradores podem visualizar a análise estratégica do WhatsApp.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const currentStatus = statusQuery.data;
  const isConfigured = !!(
    selectedIntegration?.provider_instance_id &&
    selectedIntegration?.provider_client_token &&
    selectedIntegration?.provider_token
  );
  const qrCode = currentStatus?.qr_code_base64 || selectedIntegration?.qr_code_base64 || null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-foreground">WhatsApp interno</h1>
        <p className="mt-1 text-muted-foreground">
          Área técnica para preparar a Z-API por restaurante e acompanhar a conexão do número antes de liberar o painel do cliente.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-primary" />
            <CardTitle>Configuração operacional da Z-API</CardTitle>
          </div>
          <CardDescription>
            O superadmin cadastra as credenciais uma única vez por restaurante. O dono do restaurante só escaneia o QR no painel dele.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 xl:grid-cols-[1.2fr,0.8fr]">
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
                    {currentStatus?.connected
                      ? "Conectado"
                      : currentStatus?.connection_status === "pending_qr"
                        ? "QR pendente"
                        : currentStatus?.connection_status === "awaiting_sync"
                          ? "Aguardando sincronização"
                          : currentStatus?.connection_status === "error"
                            ? "Erro"
                            : isConfigured
                              ? "Configurado, aguardando ação"
                              : "Não configurado"}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Instance ID</Label>
                  <Input value={form.instance_id} onChange={(e) => setForm((prev) => ({ ...prev, instance_id: e.target.value }))} placeholder="ID da instância Z-API" />
                </div>
                <div className="space-y-2">
                  <Label>Client-Token</Label>
                  <Input value={form.client_token} onChange={(e) => setForm((prev) => ({ ...prev, client_token: e.target.value }))} placeholder="Obrigatório em toda requisição" />
                  <p className="text-xs text-muted-foreground">
                    Cole apenas o valor do Client-Token. Não use a URL da instância nem o endpoint <span className="font-medium text-foreground">/send-text</span>.
                  </p>
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label>Token da instância</Label>
                  <Input value={form.token} onChange={(e) => setForm((prev) => ({ ...prev, token: e.target.value }))} placeholder="Token fornecido pela Z-API" />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label>País (DDI)</Label>
                  <Input value={form.country_code} onChange={(e) => setForm((prev) => ({ ...prev, country_code: normalizeDigits(e.target.value) }))} placeholder="55" />
                </div>
                <div className="space-y-2">
                  <Label>DDD</Label>
                  <Input value={form.area_code} onChange={(e) => setForm((prev) => ({ ...prev, area_code: normalizeDigits(e.target.value) }))} placeholder="11" />
                </div>
                <div className="space-y-2">
                  <Label>Número</Label>
                  <Input value={form.local_number} onChange={(e) => setForm((prev) => ({ ...prev, local_number: normalizeDigits(e.target.value) }))} placeholder="999999999" />
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending || !selectedRestaurantId}>
                  {saveConfig.isPending ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Salvar credenciais
                </Button>
                <Button variant="outline" onClick={() => generateQr.mutate()} disabled={generateQr.isPending || !isConfigured}>
                  {generateQr.isPending ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                  Gerar QR
                </Button>
                <Button variant="outline" onClick={() => statusQuery.refetch()} disabled={!selectedRestaurantId || statusQuery.isFetching}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${statusQuery.isFetching ? "animate-spin" : ""}`} />
                  Atualizar status
                </Button>
                <Button variant="outline" onClick={() => validateInstance.mutate()} disabled={validateInstance.isPending || !isConfigured}>
                  <CheckCheck className={`mr-2 h-4 w-4 ${validateInstance.isPending ? "animate-pulse" : ""}`} />
                  Validar instância
                </Button>
                <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending || !isConfigured}>
                  <Unplug className="mr-2 h-4 w-4" /> Desconectar sessão
                </Button>
              </div>

              {!isConfigured && selectedRestaurantId && (
                <Alert>
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Integração ainda não preparada</AlertTitle>
                  <AlertDescription>
                    Cadastre Instance ID, Client-Token e Token para este restaurante antes de liberar o fluxo de QR no painel do cliente.
                  </AlertDescription>
                </Alert>
              )}

              {currentStatus?.last_error && !currentStatus?.connected && (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Último erro da instância</AlertTitle>
                  <AlertDescription>{currentStatus.last_error}</AlertDescription>
                </Alert>
              )}

              {currentStatus?.info_message && currentStatus?.connected && (
                <Alert>
                  <CheckCircle2 className="h-4 w-4" />
                  <AlertTitle>Status confirmado</AlertTitle>
                  <AlertDescription>{currentStatus.info_message}</AlertDescription>
                </Alert>
              )}

              <div className="grid gap-3 md:grid-cols-3">
                <MetricCard label="Configuração" value={isConfigured ? "Preparada" : "Pendente"} success={isConfigured} />
                <MetricCard label="Conexão" value={currentStatus?.connected ? "Ativa" : "Bloqueada"} success={!!currentStatus?.connected} />
                <MetricCard label="Número" value={selectedIntegration?.connected_phone || currentStatus?.integration?.connected_phone || "—"} success={!!(selectedIntegration?.connected_phone || currentStatus?.integration?.connected_phone)} />
              </div>
            </div>

            <div className="space-y-4">
              <Card className="border-border/60">
                <CardHeader>
                  <CardTitle className="text-base">QR e monitoramento</CardTitle>
                  <CardDescription>Visão técnica para suporte e validação rápida.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {qrCode ? (
                    <div className="space-y-4">
                      <div className="mx-auto w-full max-w-[260px] rounded-md border border-border/60 bg-background p-3">
                        <img src={qrCode} alt="QR Code técnico da integração Z-API" className="h-full w-full" />
                      </div>
                      <div className="rounded-md border border-border/60 bg-muted/20 p-4 text-xs text-muted-foreground">
                        <div className="mb-2 flex items-center gap-2 font-medium text-foreground">
                          <Smartphone className="h-4 w-4 text-primary" /> QR disponível para leitura
                        </div>
                        Gere novamente se expirar ou se a instância continuar sem sincronizar.
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed border-border/60 bg-muted/20 p-8 text-center text-sm text-muted-foreground">
                      Nenhum QR disponível no momento.
                    </div>
                  )}

                  <div className="rounded-md border border-border/60 bg-muted/20 p-4 text-sm">
                    <p className="font-medium text-foreground">Fluxo do cliente</p>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                      <li>O restaurante não vê tokens nem identificadores técnicos.</li>
                      <li>No painel admin ele só verá status, QR e bloqueios de envio.</li>
                      <li>Mensagens e automações só liberam quando a conexão ficar ativa.</li>
                    </ul>
                  </div>

                  {currentStatus?.connected && (
                    <Alert>
                      <CheckCircle2 className="h-4 w-4" />
                      <AlertTitle>Integração operacional</AlertTitle>
                      <AlertDescription>
                        A conexão está ativa e o painel do restaurante já pode operar o WhatsApp com o próprio número.
                      </AlertDescription>
                    </Alert>
                  )}

                  {instanceDiagnostics && (
                    <div className="space-y-3 rounded-md border border-border/60 bg-muted/20 p-4 text-sm">
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <CheckCheck className="h-4 w-4 text-primary" /> Diagnóstico técnico da instância
                      </div>

                      {(() => {
                        const diagnosticMeta = getDiagnosticConnectionMeta(instanceDiagnostics);
                        const diagnosticInfoMessage = currentStatus?.connected && typeof instanceDiagnostics?.status?.error === "string"
                          ? instanceDiagnostics.status.error
                          : null;

                        return (
                          <>
                            <div className="grid gap-3 md:grid-cols-3">
                              <MetricCard label="Conectado" value={diagnosticMeta.connected ? "Sim" : "Não"} success={diagnosticMeta.connected} />
                              <MetricCard label="Celular conectado" value={diagnosticMeta.smartphoneConnected ? "Sim" : "Não"} success={diagnosticMeta.smartphoneConnected} />
                              <MetricCard label="Sessão ativa" value={diagnosticMeta.sessionActive ? "Sim" : "Não"} success={diagnosticMeta.sessionActive} />
                            </div>

                            {diagnosticInfoMessage && (
                              <Alert>
                                <CheckCircle2 className="h-4 w-4" />
                                <AlertTitle>Observação técnica</AlertTitle>
                                <AlertDescription>{diagnosticInfoMessage}</AlertDescription>
                              </Alert>
                            )}
                          </>
                        );
                      })()}

                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="rounded-md border border-border/60 bg-background p-3">
                          <p className="text-xs text-muted-foreground">Status da instância</p>
                          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-xs text-foreground">
                            {JSON.stringify(instanceDiagnostics.status, null, 2)}
                          </pre>
                        </div>

                        <div className="rounded-md border border-border/60 bg-background p-3">
                          <p className="text-xs text-muted-foreground">Dados do celular</p>
                          <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-words text-xs text-foreground">
                            {JSON.stringify(instanceDiagnostics.device, null, 2)}
                          </pre>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </CardContent>
      </Card>

      <Separator />

      <div className="grid gap-6 xl:grid-cols-[1.2fr,0.8fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-primary" />
                <CardTitle>Comparativo real</CardTitle>
              </div>
              <CardDescription>
                Sem alarmismo: foco em risco estrutural, aderência à política e esforço de implantação.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="text-xs">Conversas utility/mês</Label>
                  <Input
                    value={monthlyUtilityConversations}
                    onChange={(e) => setMonthlyUtilityConversations(e.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Conversas marketing/mês</Label>
                  <Input
                    value={monthlyMarketingConversations}
                    onChange={(e) => setMonthlyMarketingConversations(e.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    className="mt-1"
                  />
                </div>
              </div>

              {comparisonRows.map((item) => (
                <div key={item.provider} className="rounded-md border border-border/60 bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{item.provider}</p>
                    <Badge
                      className={
                        item.tone === "success"
                          ? "border-transparent bg-success text-success-foreground"
                          : item.tone === "warning"
                            ? "border-transparent bg-warning text-foreground"
                            : "border-transparent bg-secondary text-secondary-foreground"
                      }
                    >
                      {item.badge}
                    </Badge>
                  </div>

                  <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
                    <div>
                      <p className="text-muted-foreground">Risco real</p>
                      <p className="font-medium text-foreground">{item.risk}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Conformidade</p>
                      <p className="font-medium text-foreground">{item.compliance}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Uso do número do restaurante</p>
                      <p className="font-medium text-foreground">{item.ownership}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Setup</p>
                      <p className="font-medium text-foreground">{item.setup}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Estimativa mensal</p>
                      <p className="font-medium text-foreground">~ R$ {item.monthlyEstimate.toFixed(2).replace(".", ",")}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Leitura de preço</p>
                      <p className="font-medium text-foreground">{item.pricing}</p>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-primary" />
                <CardTitle>Sinais de decisão</CardTitle>
              </div>
              <CardDescription>Leitura rápida para escolher o próximo passo da plataforma.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {summaryCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-md border border-border/60 bg-card p-4 text-sm">
                    <div className="flex items-start gap-3">
                      <Icon className={item.tone === "success" ? "mt-0.5 h-4 w-4 text-success" : item.tone === "warning" ? "mt-0.5 h-4 w-4 text-warning" : "mt-0.5 h-4 w-4 text-primary"} />
                      <div>
                        <p className="font-medium text-foreground">{item.title}</p>
                        <p className="mt-1 text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Referência estratégica</CardTitle>
            <CardDescription>Resumo do roadmap técnico já documentado para a trilha oficial.</CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            {AUTOMACOES_WHATSAPP_API_DOC.split("\n").slice(0, 24).map((line, index) => (
              line.trim() ? <p key={index}>{line.replace(/^#+\s*/, "")}</p> : <div key={index} className="h-1" />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function MetricCard({ label, value, success }: { label: string; value: string; success: boolean }) {
  return (
    <div className="rounded-md border border-border/60 bg-muted/20 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`mt-1 text-sm font-medium ${success ? "text-success" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
