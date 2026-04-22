import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft,
  RefreshCw,
  Unplug,
  MessageSquare,
  AlertCircle,
  Copy,
  CheckCircle2,
  ShieldCheck,
  ChevronDown,
  CircleCheckBig,
  Loader2,
  Radio,
  QrCode,
  Lock,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const ORDER_STATUSES = [
  { key: "pending", label: "Pendente" },
  { key: "confirmed", label: "Confirmado" },
  { key: "preparing", label: "Em preparo" },
  { key: "ready", label: "Pronto" },
  { key: "out_for_delivery", label: "Saiu p/ entrega" },
  { key: "delivered", label: "Entregue" },
  { key: "cancelled", label: "Cancelado" },
];

const FLOW_ORDER = ["prepare", "qrcode", "connect", "sync"] as const;
type FlowStep = (typeof FLOW_ORDER)[number];
const STEP_LABELS: Record<FlowStep, string> = {
  prepare: "Configurar credenciais",
  qrcode: "Gerar QR",
  connect: "Aguardar conexão",
  sync: "Liberar envios",
};

export default function WhatsAppApi() {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [form, setForm] = useState({ instance_id: "", client_token: "", token: "", country_code: "55", area_code: "", local_number: "" });
  const {
    integration, integrationLoading,
    templates, templatesLoading,
    statusConfig,
    disconnect, syncTemplates, upsertStatusConfig,
    isConnected, connectionStatus, connectionStatusLoading, connectionStatusRefreshing,
    refreshConnectionStatus, generateQr, canSendMessages, canUseAutomation,
  } = useWhatsAppIntegration();

  const webhookUrl = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/whatsapp-webhook`;

  const copy = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    toast.success(`${label} copiado!`);
  };

  const getConfigForStatus = (status: string) => statusConfig.find((c: any) => c.order_status === status);

  const activeStep: FlowStep = (() => {
    if (isConnected) return "sync";
    if (generateQr.isPending) return "qrcode";
    if (connectionStatus?.connection_status === "pending_qr") return "qrcode";
    if (connectionStatus?.connection_status === "awaiting_sync") return "connect";
    return "prepare";
  })();

  const completedSteps = useMemo(() => {
    const steps: FlowStep[] = [];
    if (integration?.provider_instance_id) steps.push("prepare");
    if (connectionStatus?.qr_code_base64 || connectionStatus?.connection_status === "pending_qr") steps.push("qrcode");
    if (connectionStatus?.connection_status === "awaiting_sync" || isConnected) steps.push("connect");
    if (isConnected) steps.push("sync");
    return Array.from(new Set(steps));
  }, [connectionStatus, integration?.provider_instance_id, isConnected]);

  const activeIndex = FLOW_ORDER.indexOf(activeStep);
  const completedCount = completedSteps.length;
  const progressValue = isConnected
    ? 100
    : Math.max(10, Math.round(((Math.max(activeIndex, 0) + (generateQr.isPending || connectionStatusRefreshing ? 0.5 : 0)) / (FLOW_ORDER.length - 1)) * 100));

  const nextAction = (() => {
    if (isConnected) return "Integração conectada. Agora o painel libera conversa manual, campanhas e automações.";
    if (generateQr.isPending) return "Gerando o QR da Z-API e consultando o status da instância.";
    if (connectionStatus?.connection_status === "pending_qr") return "Escaneie o QR com o WhatsApp do restaurante. O painel atualiza o status automaticamente.";
    if (connectionStatus?.connection_status === "awaiting_sync") return "O QR já foi lido. Aguarde a confirmação final da conexão do aparelho.";
    if (connectionStatus?.last_error) return connectionStatus.last_error;
    return "Preencha as credenciais da instância, clique em gerar QR e só depois da conexão o envio será habilitado.";
  })();

  const handleGenerateQr = () => {
    if (!form.instance_id || !form.client_token || !form.token) {
      toast.error("Preencha instance id, token e client-token para gerar o QR.");
      return;
    }

    generateQr.mutate({
      ...form,
      connected_phone: [form.country_code, form.area_code, form.local_number].filter(Boolean).join(""),
    });
  };

  const liveStatusLabel = isConnected
    ? "Conectado"
    : connectionStatus?.connection_status === "pending_qr"
      ? "Aguardando leitura do QR"
      : connectionStatus?.connection_status === "awaiting_sync"
        ? "Sincronizando aparelho"
        : connectionStatus?.connection_status === "error"
          ? "Erro na instância"
          : "Não conectado";

  return (
    <div className="container max-w-6xl space-y-6 py-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/admin/restaurant"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <MessageSquare className="h-6 w-6 text-primary" /> WhatsApp API
          </h1>
          <p className="text-sm text-muted-foreground">Conecte o número do restaurante à API oficial para automações, templates e conversas.</p>
        </div>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Onboarding guiado do número do restaurante</CardTitle>
                {integrationLoading ? (
                  <Skeleton className="h-6 w-28" />
                ) : isConnected ? (
                  <Badge className="border-transparent bg-success text-success-foreground">
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Conectado
                  </Badge>
                ) : (
                  <Badge variant="outline">Aguardando conexão</Badge>
                )}
                {connectionStatusRefreshing && <Badge variant="outline">Atualizando ao vivo…</Badge>}
              </div>
              <CardDescription>
                Gere o QR da Z-API, acompanhe o status ao vivo e só libere envios quando o número estiver realmente conectado.
              </CardDescription>
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2 lg:min-w-[320px]">
              <div className="rounded-md border border-border/60 bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Status atual</p>
                <p className="font-medium text-foreground">{liveStatusLabel}</p>
              </div>
              <div className="rounded-md border border-border/60 bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Próximo passo</p>
                <p className="font-medium text-foreground">{isConnected ? "Usar envios e automações" : STEP_LABELS[activeStep]}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progresso da conexão</span>
              <span>{progressValue}%</span>
            </div>
            <Progress value={progressValue} className="h-2" />
            <div className="grid gap-3 lg:grid-cols-5">
              {FLOW_ORDER.map((step, index) => {
                const isDone = completedSteps.includes(step);
                const isCurrent = !isDone && step === activeStep;
                return (
                  <div
                    key={step}
                    className={cn(
                      "rounded-md border p-3 text-left transition-colors",
                      isDone && "border-success/40 bg-success/10",
                      isCurrent && "border-primary/40 bg-primary/5",
                      !isDone && !isCurrent && "border-border/60 bg-muted/20",
                    )}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted-foreground">Etapa {index + 1}</span>
                      {isDone ? (
                        <CircleCheckBig className="h-4 w-4 text-success" />
                      ) : isCurrent ? (
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      ) : (
                        <Radio className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <p className="text-sm font-medium text-foreground">{STEP_LABELS[step]}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {isConnected && integration ? (
            <div className="space-y-6">
              <div className="grid gap-4 lg:grid-cols-[1.2fr,0.8fr]">
                <div className="space-y-4 rounded-md border border-success/30 bg-success/10 p-5">
                  <div className="flex items-start gap-3">
                    <CircleCheckBig className="mt-0.5 h-5 w-5 text-success" />
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">Número conectado e pronto para automações</p>
                      <p className="text-sm text-muted-foreground">
                        A instância da Z-API está conectada e o painel já pode enviar mensagens manuais, campanhas e automações de status.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <div className="text-xs text-muted-foreground">Número conectado</div>
                      <div className="font-mono text-sm font-semibold text-foreground">{integration.connected_phone || integration.display_phone_number || "—"}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Instância</div>
                      <div className="text-sm font-semibold text-foreground">{integration.provider_instance_id || "—"}</div>
                    </div>
                  </div>

                  {integration.last_error && (
                    <div className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{integration.last_error}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-3 rounded-md border border-border/60 bg-muted/20 p-5">
                  <div>
                    <p className="text-sm font-medium text-foreground">Pós-conexão</p>
                    <p className="text-xs text-muted-foreground">Com a conexão ativa, os módulos de mensagens e automação ficam liberados automaticamente.</p>
                  </div>
                  <Button onClick={() => syncTemplates.mutate()} disabled={syncTemplates.isPending} className="w-full">
                    <RefreshCw className={cn("mr-2 h-4 w-4", syncTemplates.isPending && "animate-spin")} />
                    {syncTemplates.isPending ? "Sincronizando templates…" : "Sincronizar templates agora"}
                  </Button>
                  <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending} className="w-full">
                    <Unplug className="mr-2 h-4 w-4" /> Desconectar número
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.15fr,0.85fr]">
              <div className="space-y-5">
                <div className="rounded-md border border-border/60 bg-muted/20 p-5">
                  <div className="mb-4 space-y-1">
                    <p className="text-base font-medium text-foreground">Como o restaurante conecta o próprio número pela Z-API</p>
                    <p className="text-sm text-muted-foreground">
                      O painel gera o QR com base nas credenciais da instância Z-API. Depois do scan, o status muda ao vivo e só então o envio fica disponível.
                    </p>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    {[
                      {
                        title: "1. Preencher credenciais",
                        description: "Informe instance id, token e client-token da instância do restaurante.",
                      },
                      {
                        title: "2. Gerar e ler QR",
                         description: "Clique em gerar QR e escaneie com o WhatsApp do restaurante usando o celular correto.",
                      },
                      {
                        title: "3. Liberar operação",
                        description: "Quando o status virar conectado, conversa manual, campanhas e automações são liberadas.",
                      },
                    ].map((step) => (
                      <div key={step.title} className="rounded-md border border-border/60 bg-background p-4 text-xs">
                        <p className="font-medium text-foreground">{step.title}</p>
                        <p className="mt-1 text-muted-foreground">{step.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-border/60 bg-background p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <QrCode className="h-4 w-4 text-primary" /> Conexão Z-API por QR Code
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Instance ID</Label>
                      <Input value={form.instance_id} onChange={(e) => setForm((prev) => ({ ...prev, instance_id: e.target.value }))} placeholder="Ex: 3A1B2C..." />
                    </div>
                    <div className="space-y-2">
                      <Label>Client-Token</Label>
                      <Input value={form.client_token} onChange={(e) => setForm((prev) => ({ ...prev, client_token: e.target.value }))} placeholder="Obrigatório em toda requisição" />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label>Token da instância</Label>
                      <Input value={form.token} onChange={(e) => setForm((prev) => ({ ...prev, token: e.target.value }))} placeholder="Token da instância Z-API" />
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label>País (DDI)</Label>
                      <Input value={form.country_code} onChange={(e) => setForm((prev) => ({ ...prev, country_code: e.target.value }))} placeholder="55" />
                    </div>
                    <div className="space-y-2">
                      <Label>DDD</Label>
                      <Input value={form.area_code} onChange={(e) => setForm((prev) => ({ ...prev, area_code: e.target.value }))} placeholder="11" />
                    </div>
                    <div className="space-y-2">
                      <Label>Número</Label>
                      <Input value={form.local_number} onChange={(e) => setForm((prev) => ({ ...prev, local_number: e.target.value }))} placeholder="999999999" />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button onClick={handleGenerateQr} disabled={generateQr.isPending}>
                      <QrCode className="mr-2 h-4 w-4" />
                      {generateQr.isPending ? "Gerando QR…" : "Gerar QR"}
                    </Button>
                    <Button variant="outline" onClick={() => refreshConnectionStatus()} disabled={connectionStatusLoading || generateQr.isPending}>
                      <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} /> Atualizar status
                    </Button>
                  </div>

                  {connectionStatus?.qr_code_base64 ? (
                    <div className="grid gap-4 lg:grid-cols-[220px,1fr] items-start rounded-md border border-border/60 bg-muted/20 p-4">
                      <div className="rounded-md border border-border/60 bg-background p-3">
                        <img src={connectionStatus.qr_code_base64} alt="QR Code da instância Z-API" className="h-full w-full" />
                      </div>
                      <div className="space-y-3 text-sm">
                        <div className="flex items-center gap-2 font-medium text-foreground">
                          <Smartphone className="h-4 w-4 text-primary" /> Escaneie com o WhatsApp do restaurante
                        </div>
                        <p className="text-muted-foreground">Deixe esta tela aberta. O painel consulta a instância automaticamente e atualiza o status em tempo real.</p>
                        <Badge variant="outline">{liveStatusLabel}</Badge>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-md border border-dashed border-border/60 bg-muted/20 p-6 text-sm text-muted-foreground">
                      Gere o QR para exibir o código de conexão aqui.
                    </div>
                  )}
                </div>

                <div className="rounded-md border border-border/60 bg-background p-5">
                  <div className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                    <ShieldCheck className="h-4 w-4 text-primary" /> Próximo passo do restaurante
                  </div>
                  <p className="text-sm text-muted-foreground">{nextAction}</p>
                  {!isConnected && (
                    <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
                      Enquanto a instância não estiver conectada, os módulos de conversa, campanhas e automações devem permanecer bloqueados.
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-md border border-border/60 bg-muted/20 p-5">
                  <p className="text-sm font-medium text-foreground">Liberado somente quando conectar</p>
                  <div className="mt-3 space-y-3">
                    {[
                      { title: "Conversa manual", enabled: canSendMessages },
                      { title: "Campanhas em massa", enabled: canSendMessages },
                      { title: "Automações por status", enabled: canUseAutomation },
                    ].map((item) => (
                      <div key={item.title} className="rounded-md border border-border/60 bg-background p-4 text-xs flex items-center justify-between gap-3">
                        <p className="font-medium text-foreground">{item.title}</p>
                        <Badge variant={item.enabled ? "default" : "outline"} className={!item.enabled ? "gap-1" : ""}>
                          {!item.enabled && <Lock className="h-3 w-3" />}
                          {item.enabled ? "Liberado" : "Bloqueado"}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-border/60 bg-muted/20 p-5 text-sm">
                  <p className="font-medium text-foreground">Status ao vivo da instância</p>
                  <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                    <p>O status é consultado periodicamente na Z-API e reflete se o celular já leu o QR e se a instância ficou realmente conectada.</p>
                    <p>Enquanto o status não for <strong>Conectado</strong>, o painel mantém envios e automações bloqueados.</p>
                    <p>Se o QR expirar ou travar, clique em <strong>Gerar QR</strong> novamente para renovar.</p>
                  </div>
                </div>

                <div className="rounded-md border border-border/60 bg-muted/20 p-5 text-sm">
                  <p className="font-medium text-foreground">O que fazer se travar no meio</p>
                  <ul className="mt-3 list-disc space-y-2 pl-4 text-xs text-muted-foreground">
                    <li>Confirme se instance id, token e client-token pertencem à mesma instância.</li>
                    <li>Se o QR não aparecer ou vencer, gere um novo QR.</li>
                    <li>Se o celular leu o QR e o status não mudou, atualize o status ou reinicie a instância no painel da Z-API.</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <div className="rounded-md border border-border/60 bg-muted/20 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Configurações avançadas</p>
                  <p className="text-xs text-muted-foreground">Deixe isso recolhido na rotina. Aqui ficam apenas dados técnicos da integração.</p>
                </div>
                <CollapsibleTrigger asChild>
                  <Button variant="outline" size="sm">
                    {advancedOpen ? "Ocultar avançado" : "Ver configurações avançadas"}
                    <ChevronDown className={cn("ml-2 h-4 w-4 transition-transform", advancedOpen && "rotate-180")} />
                  </Button>
                </CollapsibleTrigger>
              </div>

              <CollapsibleContent className="space-y-4 pt-4">
                <div className="rounded-md border border-border/60 bg-background p-4 text-xs space-y-3">
                  <p className="font-medium text-foreground">Webhook (avançado)</p>
                  <div>
                    <Label className="text-xs">Callback URL</Label>
                    <div className="mt-1 flex gap-2">
                      <Input readOnly value={webhookUrl} className="font-mono text-xs" />
                      <Button size="icon" variant="outline" onClick={() => copy(webhookUrl, "URL")}>
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Status ao vivo</Label>
                    <p className="text-muted-foreground">{liveStatusLabel}{connectionStatus?.smartphone_connected ? " • aparelho já pareado" : ""}</p>
                  </div>
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>
        </CardContent>
      </Card>

      {isConnected && (
        <Tabs defaultValue="templates">
          <TabsList>
            <TabsTrigger value="templates">Templates ({templates.length})</TabsTrigger>
            <TabsTrigger value="status">Automação por status</TabsTrigger>
          </TabsList>

          <TabsContent value="templates" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Templates aprovados</CardTitle>
                      <CardDescription>Espaço reservado para reaproveitar configurações já existentes no painel</CardDescription>
                  </div>
                  <Button onClick={() => syncTemplates.mutate()} disabled={syncTemplates.isPending} size="sm">
                    <RefreshCw className={cn("mr-2 h-4 w-4", syncTemplates.isPending && "animate-spin")} /> Sincronizar
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {templatesLoading ? <Skeleton className="h-32" /> : templates.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                      <p>Nenhum item sincronizado ainda.</p>
                      <p className="mt-2 text-xs">Na Z-API o envio principal será por texto livre, mídia e automações do próprio sistema.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {templates.map((t: any) => (
                      <div key={t.id} className="flex items-start justify-between rounded-md border p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-foreground">{t.name}</span>
                            <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                            <Badge
                              className={cn(
                                "border-transparent text-[10px]",
                                t.status === "approved" && "bg-success text-success-foreground",
                                t.status === "rejected" && "bg-destructive text-destructive-foreground",
                                t.status !== "approved" && t.status !== "rejected" && "bg-warning text-foreground",
                              )}
                            >
                              {t.status}
                            </Badge>
                          </div>
                          <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">{t.body_text}</p>
                          {Array.isArray(t.variables) && t.variables.length > 0 && (
                            <p className="mt-1 text-[10px] text-muted-foreground">Variáveis: {t.variables.map((v: number) => `{{${v}}}`).join(" ")}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="status" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Notificações automáticas por status</CardTitle>
                <CardDescription>Escolha qual template é enviado quando um pedido muda de status</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {ORDER_STATUSES.map((s) => {
                  const cfg = getConfigForStatus(s.key);
                  const approved = templates.filter((t: any) => t.status === "approved");
                  return (
                    <div key={s.key} className="flex items-center gap-3 rounded-md border p-3">
                      <Switch
                        checked={cfg?.is_enabled ?? false}
                        onCheckedChange={(v) => upsertStatusConfig.mutate({
                          order_status: s.key, template_id: cfg?.template_id ?? null, is_enabled: v,
                        })}
                      />
                      <div className="w-32 text-sm font-medium text-foreground">{s.label}</div>
                      <Select
                        value={cfg?.template_id ?? "none"}
                        onValueChange={(v) => upsertStatusConfig.mutate({
                          order_status: s.key, template_id: v === "none" ? null : v, is_enabled: cfg?.is_enabled ?? true,
                        })}
                      >
                        <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione um template" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— Nenhum —</SelectItem>
                          {approved.map((t: any) => (
                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
                {templates.filter((t: any) => t.status === "approved").length === 0 && (
                  <p className="py-2 text-center text-xs text-muted-foreground">
                    A integração está conectada, mas não há templates sincronizados. Os envios livres continuam liberados normalmente.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
