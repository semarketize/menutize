import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock3,
  Loader2,
  MessageCircle,
  MessagesSquare,
  QrCode,
  RefreshCw,
  Send,
  Settings2,
  Smartphone,
  TestTube2,
  Webhook,
  Wifi,
  WifiOff,
} from "lucide-react";

import { useCRM } from "@/hooks/useCRM";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { ConversationsTab } from "@/components/admin/ConversationsTab";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  try {
    return format(new Date(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return "—";
  }
}

function statusBadgeVariant(connected: boolean, isError: boolean) {
  if (connected) return "default" as const;
  if (isError) return "destructive" as const;
  return "outline" as const;
}

function payloadPreview(payload: unknown) {
  if (!payload) return "—";
  const raw = typeof payload === "string" ? payload : JSON.stringify(payload);
  return raw.length > 100 ? `${raw.slice(0, 100)}…` : raw;
}

export default function WhatsAppApi() {
  const crm = useCRM();
  const [tab, setTab] = useState("overview");
  const [testPhone, setTestPhone] = useState("");
  const [testMessage, setTestMessage] = useState("Olá! Esta é uma mensagem de teste enviada pelo painel.");

  const {
    integration,
    integrationLoading,
    integrationConfigured,
    connectionStatus,
    connectionStatusLoading,
    connectionStatusRefreshing,
    refreshConnectionStatus,
    generateQr,
    disconnect,
    diagnostics,
    sendTestMessage,
    conversations,
    conversationsLoading,
    messageLogs,
    messageLogsLoading,
    webhookEvents,
    webhookEventsLoading,
    webhookReady,
    hasInboundEvents,
    latestWebhookEvent,
    canSendMessages,
    canUseAutomation,
    infoMessage,
    isConnected,
  } = useWhatsAppIntegration();

  const webhookConfig = useQuery({
    queryKey: ["whatsapp-config", crm.restaurant?.id],
    enabled: !!crm.restaurant?.id,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-config");
      if (error) throw error;
      return data as { webhook_url: string; provider: string; restaurant_id: string | null };
    },
  });

  const diagnosticsData = diagnostics.data as any;
  const activePhone = connectionStatus?.device?.phone || connectionStatus?.device?.phoneNumber || connectionStatus?.device?.number || integration?.connected_phone || integration?.display_phone_number || null;
  const phoneSource = connectionStatus?.phone_source === "zapi_device"
    ? "Validado pela Z-API"
    : activePhone
      ? "Registro salvo na integração"
      : "Sem validação ainda";

  const isError = connectionStatus?.connection_status === "error";
  const statusLabel = isConnected
    ? "Conectado"
    : connectionStatus?.connection_status === "pending_qr"
      ? "Aguardando leitura do QR"
      : connectionStatus?.connection_status === "awaiting_sync"
        ? "Celular reconhecido, sincronizando"
        : connectionStatus?.connection_status === "not_configured"
          ? "Credenciais pendentes"
          : isError
            ? "Falha de conexão"
            : "Desconectado";

  const recentEvents = useMemo(() => {
    const messageEvents = (conversations || []).slice(0, 30).map((message) => ({
      id: `msg-${message.id}`,
      created_at: message.created_at,
      type: message.direction === "inbound" ? "Mensagem recebida" : "Mensagem enviada",
      phone: message.customer_phone,
      status: message.status,
      preview: message.message_text,
      source: message.message_type,
    }));

    const logEvents = (messageLogs || []).slice(0, 30).map((log) => ({
      id: `log-${log.id}`,
      created_at: log.failed_at || log.read_at || log.delivered_at || log.sent_at || log.created_at,
      type: "Evento técnico",
      phone: log.to_phone,
      status: log.provider_status || log.status,
      preview: log.error_message || payloadPreview(log.raw_response || log.payload),
      source: log.template_name || log.message_type,
    }));

    const webhookRows = (webhookEvents || []).slice(0, 30).map((event) => ({
      id: `webhook-${event.id}`,
      created_at: event.created_at,
      type: "Webhook",
      phone: event.customer_phone || "—",
      status: event.event_status || event.event_type,
      preview: event.payload_summary || payloadPreview(event.payload),
      source: event.provider,
    }));

    return [...messageEvents, ...logEvents, ...webhookRows]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 20);
  }, [conversations, messageLogs, webhookEvents]);

  const setupChecklist = [
    { label: "Salvar Instance ID", done: !!integration?.provider_instance_id },
    { label: "Salvar Token da instância", done: !!integration?.provider_token },
    { label: "Salvar Client-Token", done: !!integration?.provider_client_token },
    { label: "Validar credenciais", done: integrationConfigured && connectionStatus?.connection_status !== "not_configured" },
    { label: "Gerar QR Code", done: !!(connectionStatus?.qr_code_base64 || integration?.qr_code_base64) || isConnected },
    { label: "Escanear com o celular", done: !!connectionStatus?.smartphone_connected || isConnected },
    { label: "Confirmar instância conectada", done: isConnected },
    { label: "Configurar webhook", done: webhookReady },
    { label: "Testar envio", done: !!messageLogs?.length },
    { label: "Receber eventos", done: hasInboundEvents || !!latestWebhookEvent },
  ];

  const qrCode = connectionStatus?.qr_code_base64 || integration?.qr_code_base64 || null;

  return (
    <div className="container max-w-7xl space-y-6 py-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/admin/restaurant"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <MessagesSquare className="h-6 w-6 text-primary" /> WhatsApp do restaurante
          </h1>
          <p className="text-sm text-muted-foreground">
            Conexão, conversas, testes, histórico de envios e diagnóstico da operação em um só lugar.
          </p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr,0.65fr]">
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>Status operacional</CardTitle>
                  {integrationLoading || connectionStatusLoading ? (
                    <Skeleton className="h-6 w-40" />
                  ) : (
                    <Badge
                      variant={statusBadgeVariant(isConnected, isError)}
                      className={cn(isConnected && "border-transparent bg-success text-success-foreground")}
                    >
                      {isConnected ? <Wifi className="mr-1 h-3 w-3" /> : <WifiOff className="mr-1 h-3 w-3" />}
                      {statusLabel}
                    </Badge>
                  )}
                  {connectionStatusRefreshing && <Badge variant="outline">Atualizando…</Badge>}
                </div>
                <CardDescription>
                  O número cadastrado do restaurante fica separado do número realmente validado pela instância.
                </CardDescription>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => refreshConnectionStatus()} disabled={connectionStatusLoading}>
                  <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} />
                  Atualizar status
                </Button>
                <Button onClick={() => generateQr.mutate()} disabled={generateQr.isPending || !integrationConfigured}>
                  {generateQr.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                  {qrCode ? "Gerar novo QR" : "Gerar QR"}
                </Button>
                <Button variant="outline" onClick={() => diagnostics.mutate()} disabled={diagnostics.isPending || !integrationConfigured}>
                  {diagnostics.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <TestTube2 className="mr-2 h-4 w-4" />}
                  Validar instância
                </Button>
                {integrationConfigured && (
                  <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                    {disconnect.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <WifiOff className="mr-2 h-4 w-4" />}
                    Desconectar
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-md border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Telefone cadastrado do restaurante</p>
              <p className="mt-1 text-sm font-medium text-foreground">{crm.restaurant?.phone || "—"}</p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Telefone validado pela instância</p>
              <p className="mt-1 text-sm font-medium text-foreground">{activePhone || "Não validado"}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{phoneSource}</p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Última sincronização</p>
              <p className="mt-1 text-sm font-medium text-foreground">{formatDateTime(integration?.last_synced_at || connectionStatus?.integration?.last_synced_at)}</p>
            </div>
            <div className="rounded-md border border-border bg-muted/20 p-4">
              <p className="text-xs text-muted-foreground">Webhook</p>
                      <p className="mt-1 text-sm font-medium text-foreground">{webhookReady ? "Configurado" : "Pendente"}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">{integration?.webhook_url || webhookConfig.data?.webhook_url || "Sem URL disponível"}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Checklist do setup</CardTitle>
            <CardDescription>Mostra exatamente em qual etapa a integração está.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {setupChecklist.map((item) => (
              <div key={item.label} className="flex items-center justify-between rounded-md border border-border bg-background px-3 py-2">
                <span className="text-sm text-foreground">{item.label}</span>
                <Badge variant={item.done ? "default" : "outline"} className={cn(item.done && "border-transparent bg-success text-success-foreground")}>
                  {item.done ? <CheckCircle2 className="mr-1 h-3 w-3" /> : <Clock3 className="mr-1 h-3 w-3" />}
                  {item.done ? "OK" : "Pendente"}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {connectionStatus?.last_error && !isConnected && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Falha atual da integração</AlertTitle>
          <AlertDescription>{connectionStatus.last_error}</AlertDescription>
        </Alert>
      )}

      {infoMessage && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Status retornado pela Z-API</AlertTitle>
          <AlertDescription>{infoMessage}</AlertDescription>
        </Alert>
      )}

      <Tabs value={tab} onValueChange={setTab} className="space-y-4">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-2 p-1 md:grid-cols-5">
          <TabsTrigger value="overview" className="gap-2"><Settings2 className="h-4 w-4" /> Visão geral</TabsTrigger>
          <TabsTrigger value="connect" className="gap-2"><QrCode className="h-4 w-4" /> Conectar número</TabsTrigger>
          <TabsTrigger value="conversations" className="gap-2"><MessageCircle className="h-4 w-4" /> Conversas</TabsTrigger>
          <TabsTrigger value="deliveries" className="gap-2"><Bot className="h-4 w-4" /> Envios e automações</TabsTrigger>
          <TabsTrigger value="diagnostics" className="gap-2"><Webhook className="h-4 w-4" /> Eventos e diagnóstico</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[1fr,1fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">O que já está funcional</CardTitle>
                <CardDescription>Resumo do que o restaurante consegue operar agora.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                {[
                  { title: "Envio manual", enabled: canSendMessages, text: canSendMessages ? "Mensagens já podem ser enviadas pela tela de conversas." : "Bloqueado até a instância conectar de verdade." },
                  { title: "Automações", enabled: canUseAutomation, text: canUseAutomation ? "Notificações automáticas já podem disparar com rastreio completo." : "As automações ficam bloqueadas até conexão real + webhook pronto." },
                  { title: "Histórico", enabled: (conversations || []).length > 0, text: (conversations || []).length > 0 ? "O histórico já está aparecendo no painel." : "Ainda não há mensagens registradas." },
                  { title: "Recebimento de eventos", enabled: webhookReady && (!!latestWebhookEvent || hasInboundEvents), text: webhookReady ? ((!!latestWebhookEvent || hasInboundEvents) ? "Eventos já estão chegando ao sistema." : "Webhook salvo, aguardando primeiro retorno do provedor.") : "Sem webhook salvo, o chat fica incompleto." },
                ].map((item) => (
                  <div key={item.title} className="rounded-md border border-border bg-muted/20 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-medium text-foreground">{item.title}</p>
                      <Badge variant={item.enabled ? "default" : "outline"} className={cn(item.enabled && "border-transparent bg-success text-success-foreground")}>
                        {item.enabled ? "Ativo" : "Pendente"}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">{item.text}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Últimos eventos recebidos</CardTitle>
                <CardDescription>Mensagens e eventos técnicos mais recentes.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {recentEvents.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border bg-muted/10 p-8 text-center text-sm text-muted-foreground">
                    Ainda não há eventos ou mensagens registrados.
                  </div>
                ) : recentEvents.map((event) => (
                  <div key={event.id} className="rounded-md border border-border bg-background p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{event.type}</Badge>
                        <span className="text-xs text-muted-foreground">{event.source}</span>
                      </div>
                      <span className="text-xs text-muted-foreground">{formatDateTime(event.created_at)}</span>
                    </div>
                    <p className="mt-2 text-sm text-foreground">{event.phone}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{event.status} • {event.preview}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="connect" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[0.95fr,1.05fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">QR Code de conexão</CardTitle>
                <CardDescription>Use o celular do restaurante para conectar a instância.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {qrCode ? (
                  <div className="mx-auto w-full max-w-[320px] rounded-md border border-border bg-background p-4">
                    <img src={qrCode} alt="QR Code do WhatsApp" className="h-full w-full" />
                  </div>
                ) : (
                  <div className="rounded-md border border-dashed border-border bg-muted/10 p-10 text-center text-sm text-muted-foreground">
                    Nenhum QR disponível agora. Gere um novo QR quando a credencial já estiver salva.
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Instância</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{integration?.provider_instance_id || "Não informada"}</p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Conectado em</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{formatDateTime(integration?.connected_at)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Passo a passo</CardTitle>
                <CardDescription>Fluxo prático para tirar a dúvida do que falta configurar.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  "Confirme no Super Admin se Instance ID, Token e Client-Token foram salvos.",
                  "Clique em 'Atualizar status' para validar as credenciais contra a Z-API.",
                  "Gere o QR Code nesta tela e escaneie com o WhatsApp do restaurante.",
                  "Aguarde o status mudar para conectado e confira o telefone validado pela instância.",
                  "Copie a URL de webhook exibida na aba de diagnóstico e configure no painel da Z-API.",
                  "Use o teste de envio para garantir que mensagens e eventos estão retornando ao sistema.",
                ].map((step, index) => (
                  <div key={step} className="flex gap-3 rounded-md border border-border bg-background p-3">
                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                      {index + 1}
                    </div>
                    <p className="text-sm text-foreground">{step}</p>
                  </div>
                ))}

                {!webhookReady && (
                  <Alert>
                    <Webhook className="h-4 w-4" />
                    <AlertTitle>Webhook ainda não configurado</AlertTitle>
                    <AlertDescription>
                      Sem webhook, mensagens recebidas e atualizações de status podem não entrar no histórico.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="conversations" className="space-y-4">
          {crm.restaurant ? (
            <ConversationsTab
              restaurantId={crm.restaurant.id}
              customers={crm.customers}
              replaceVariables={crm.replaceVariables}
              embedded
            />
          ) : (
            <Card><CardContent className="p-8 text-sm text-muted-foreground">Carregando conversas…</CardContent></Card>
          )}
        </TabsContent>

        <TabsContent value="deliveries" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[0.7fr,1.3fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Teste de envio</CardTitle>
                <CardDescription>Envie uma mensagem real para validar a conexão da instância.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Número de destino</label>
                  <Input value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="(11) 99999-9999" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Mensagem</label>
                  <Textarea value={testMessage} onChange={(e) => setTestMessage(e.target.value)} rows={5} />
                </div>
                <Button
                  className="w-full"
                  disabled={!canSendMessages || sendTestMessage.isPending || !testPhone.trim() || !testMessage.trim()}
                  onClick={() => sendTestMessage.mutate({ to_phone: testPhone, message: testMessage })}
                >
                  {sendTestMessage.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                  Enviar mensagem de teste
                </Button>
                 {!canSendMessages && (
                   <p className="text-xs text-muted-foreground">O teste só fica disponível depois que a Z-API confirmar a conexão.</p>
                 )}
                 {isConnected && !webhookReady && (
                   <p className="text-xs text-muted-foreground">Você já pode testar envio manual, mas as automações seguem bloqueadas até o webhook ficar pronto.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Histórico de envios e automações</CardTitle>
                <CardDescription>Mensagens manuais, automações, campanhas e retornos do provedor.</CardDescription>
              </CardHeader>
              <CardContent>
                {messageLogsLoading ? (
                  <div className="space-y-2">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-12 w-full" />
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Quando</TableHead>
                        <TableHead>Destino</TableHead>
                        <TableHead>Origem</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Detalhe</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(messageLogs || []).slice(0, 20).map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs text-muted-foreground">{formatDateTime(log.sent_at || log.created_at)}</TableCell>
                          <TableCell className="text-sm text-foreground">{log.to_phone}</TableCell>
                          <TableCell className="text-sm text-foreground">{log.template_name || log.message_type}</TableCell>
                          <TableCell>
                            <Badge variant={log.status === "failed" ? "destructive" : log.status === "read" || log.status === "delivered" || log.status === "sent" ? "default" : "outline"}>
                              {log.provider_status || log.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-[320px] text-xs text-muted-foreground">{log.error_message || payloadPreview(log.raw_response || log.payload)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="diagnostics" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[0.95fr,1.05fr]">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Webhook e ambiente</CardTitle>
                <CardDescription>O que precisa estar configurado na Z-API para a operação ficar completa.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-md border border-border bg-muted/20 p-4">
                  <p className="text-xs text-muted-foreground">URL esperada do webhook</p>
                  <p className="mt-1 break-all text-sm font-medium text-foreground">{webhookConfig.data?.webhook_url || "Carregando…"}</p>
                </div>
                <div className="rounded-md border border-border bg-muted/20 p-4">
                  <p className="text-xs text-muted-foreground">Webhook salvo na integração</p>
                  <p className="mt-1 break-all text-sm font-medium text-foreground">{integration?.webhook_url || "Ainda não salvo"}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-md border border-border bg-background p-3 text-center">
                    <p className="text-xs text-muted-foreground">Credenciais</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{integrationConfigured ? "Completas" : "Pendentes"}</p>
                  </div>
                  <div className="rounded-md border border-border bg-background p-3 text-center">
                    <p className="text-xs text-muted-foreground">Webhook</p>
                     <p className="mt-1 text-sm font-medium text-foreground">{webhookReady ? "Salvo" : "Faltando"}</p>
                  </div>
                  <div className="rounded-md border border-border bg-background p-3 text-center">
                    <p className="text-xs text-muted-foreground">Eventos</p>
                     <p className="mt-1 text-sm font-medium text-foreground">{!!latestWebhookEvent || hasInboundEvents ? "Chegando" : "Sem retorno"}</p>
                  </div>
                </div>

                <Alert>
                  <Webhook className="h-4 w-4" />
                  <AlertTitle>Como configurar no provedor</AlertTitle>
                   <AlertDescription>
                     Cadastre a URL acima no painel da Z-API e confirme o retorno do primeiro evento. Sem isso, o histórico de mensagens recebidas e os status de entrega não ficam confiáveis aqui no sistema.
                  </AlertDescription>
                </Alert>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Diagnóstico técnico</CardTitle>
                <CardDescription>Resumo do retorno real da instância e do aparelho conectado.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Conexão da instância</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{diagnosticsData?.connected ? "Conectada" : isConnected ? "Conectada" : "Não conectada"}</p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Celular conectado</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{diagnosticsData?.smartphone_connected || connectionStatus?.smartphone_connected ? "Sim" : "Não"}</p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Número retornado pelo device</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{diagnosticsData?.resolved_phone || activePhone || "—"}</p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Origem do número</p>
                    <p className="mt-1 text-sm font-medium text-foreground">{diagnosticsData?.phone_source === "zapi_device" ? "Z-API /device" : phoneSource}</p>
                  </div>
                </div>

                <div className="rounded-md border border-border bg-background p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
                    <Smartphone className="h-4 w-4 text-primary" /> Payload resumido do device/status
                  </div>
                  <pre className="max-h-[320px] overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
                    {JSON.stringify({
                      status: diagnosticsData?.status || connectionStatus?.device || connectionStatus,
                      device: diagnosticsData?.device || connectionStatus?.device || null,
                    }, null, 2)}
                  </pre>
                </div>

                <div className="rounded-md border border-border bg-background p-4">
                  <div className="mb-2 flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                    <span>Últimos webhooks recebidos</span>
                    {webhookEventsLoading && <span className="text-xs text-muted-foreground">Carregando…</span>}
                  </div>
                  <div className="space-y-2">
                    {(webhookEvents || []).slice(0, 6).map((event) => (
                      <div key={event.id} className="rounded-md border border-border bg-muted/20 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Badge variant="outline">{event.event_type}</Badge>
                            <span className="text-xs text-muted-foreground">{event.customer_phone || "Sem telefone"}</span>
                          </div>
                          <span className="text-xs text-muted-foreground">{formatDateTime(event.created_at)}</span>
                        </div>
                        <p className="mt-2 text-xs text-muted-foreground">{event.payload_summary || payloadPreview(event.payload)}</p>
                      </div>
                    ))}
                    {!webhookEventsLoading && !(webhookEvents || []).length && (
                      <div className="rounded-md border border-dashed border-border bg-muted/10 p-4 text-xs text-muted-foreground">
                        Nenhum webhook recebido ainda. Depois de configurar a URL no provedor, faça um teste de envio e uma resposta real para validar o retorno.
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>

      {(conversationsLoading || crm.isLoading) && (
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}
    </div>
  );
}