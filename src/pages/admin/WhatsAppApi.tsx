import { Link } from "react-router-dom";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  MessageSquare,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Unplug,
  Wifi,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";

const capabilityCards = [
  { title: "Conversa manual", key: "messages" },
  { title: "Campanhas", key: "campaigns" },
  { title: "Automações de status", key: "automations" },
] as const;

export default function WhatsAppApi() {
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
    canSendMessages,
    canUseAutomation,
    infoMessage,
    isConnected,
  } = useWhatsAppIntegration();

  const isNotPrepared = connectionStatus?.connection_status === "not_configured" || (!integrationLoading && !integrationConfigured);
  const qrCode = connectionStatus?.qr_code_base64 || integration?.qr_code_base64 || null;
  const liveStatusLabel = isConnected
    ? "Conectado"
    : connectionStatus?.connection_status === "pending_qr"
      ? "Aguardando leitura do QR"
      : connectionStatus?.connection_status === "awaiting_sync"
        ? "Finalizando conexão"
        : connectionStatus?.connection_status === "error"
          ? "Erro na conexão"
          : isNotPrepared
            ? "Aguardando preparação interna"
            : "Desconectado";

  const statusTone = isConnected ? "default" : connectionStatus?.connection_status === "error" ? "destructive" : "outline";

  return (
    <div className="container max-w-6xl space-y-6 py-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/admin/restaurant"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <MessageSquare className="h-6 w-6 text-primary" /> WhatsApp
          </h1>
          <p className="text-sm text-muted-foreground">
            Conecte o número do restaurante por QR Code para liberar mensagens e automações.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Status da conexão</CardTitle>
                {integrationLoading || connectionStatusLoading ? (
                  <Skeleton className="h-6 w-32" />
                ) : (
                  <Badge variant={statusTone} className={cn(isConnected && "border-transparent bg-success text-success-foreground")}>
                    {isConnected ? <Wifi className="mr-1 h-3 w-3" /> : <WifiOff className="mr-1 h-3 w-3" />}
                    {liveStatusLabel}
                  </Badge>
                )}
                {connectionStatusRefreshing && <Badge variant="outline">Atualizando…</Badge>}
              </div>
              <CardDescription>
                As credenciais técnicas são preparadas internamente. Aqui você só precisa gerar o QR, escanear e acompanhar o status.
              </CardDescription>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                onClick={() => generateQr.mutate()}
                disabled={generateQr.isPending || isNotPrepared}
              >
                {generateQr.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                {qrCode ? "Gerar novo QR" : "Gerar QR"}
              </Button>
              <Button
                variant="outline"
                onClick={() => refreshConnectionStatus()}
                disabled={connectionStatusLoading || generateQr.isPending || isNotPrepared}
              >
                <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} />
                Atualizar status
              </Button>
              {integrationConfigured && (
                <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                  {disconnect.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
                  Desconectar
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {isNotPrepared && (
            <Alert>
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>Integração ainda não configurada</AlertTitle>
              <AlertDescription>
                Assim que a equipe preparar a conexão do seu restaurante, o botão de gerar QR ficará disponível aqui.
              </AlertDescription>
            </Alert>
          )}

          {connectionStatus?.last_error && !isNotPrepared && !isConnected && (
            <Alert variant="destructive">
              <ShieldAlert className="h-4 w-4" />
              <AlertTitle>Falha ao consultar a conexão</AlertTitle>
              <AlertDescription>{connectionStatus.last_error}</AlertDescription>
            </Alert>
          )}

          {infoMessage && isConnected && (
            <Alert>
              <Wifi className="h-4 w-4" />
              <AlertTitle>Status confirmado</AlertTitle>
              <AlertDescription>{infoMessage}</AlertDescription>
            </Alert>
          )}

          <div className="grid gap-6 lg:grid-cols-[1.05fr,0.95fr]">
            <div className="space-y-4">
              <Card className="border-border/60">
                <CardHeader>
                  <CardTitle className="text-base">Como funciona</CardTitle>
                  <CardDescription>Fluxo simples para o restaurante operar com o próprio número.</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-3">
                  {[
                    {
                      title: "1. Gerar QR",
                      description: "Clique no botão quando a integração já estiver preparada internamente.",
                    },
                    {
                      title: "2. Escanear",
                      description: "Abra o WhatsApp do restaurante no celular e leia o QR exibido na tela.",
                    },
                    {
                      title: "3. Aguardar conexão",
                      description: "Quando o status virar conectado, campanhas, conversas e automações serão liberadas.",
                    },
                  ].map((step) => (
                    <div key={step.title} className="rounded-md border border-border/60 bg-muted/20 p-4">
                      <p className="text-sm font-medium text-foreground">{step.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{step.description}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card className="border-border/60">
                <CardHeader>
                  <CardTitle className="text-base">Disponibilidade dos recursos</CardTitle>
                  <CardDescription>Os módulos abaixo só ficam ativos quando o WhatsApp estiver conectado.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {capabilityCards.map((item) => {
                    const enabled = item.key === "automations" ? canUseAutomation : canSendMessages;
                    return (
                      <div key={item.title} className="flex items-center justify-between rounded-md border border-border/60 bg-background p-4">
                        <div>
                          <p className="text-sm font-medium text-foreground">{item.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {enabled ? "Liberado para uso." : "Será liberado automaticamente após a conexão."}
                          </p>
                        </div>
                        <Badge variant={enabled ? "default" : "outline"} className={cn(enabled && "border-transparent bg-success text-success-foreground")}>
                          {!enabled && <Lock className="mr-1 h-3 w-3" />}
                          {enabled ? "Liberado" : "Bloqueado"}
                        </Badge>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>

            <Card className="border-border/60">
              <CardHeader>
                <CardTitle className="text-base">QR Code de conexão</CardTitle>
                <CardDescription>
                  {isConnected
                    ? "O número já está conectado ao painel."
                    : isNotPrepared
                      ? "Aguardando preparação interna da integração."
                      : qrCode
                        ? "Use o celular do restaurante para escanear o QR abaixo."
                        : "Gere o QR para iniciar a conexão."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {qrCode ? (
                  <div className="space-y-4">
                    <div className="mx-auto w-full max-w-[320px] rounded-md border border-border/60 bg-background p-4">
                      <img src={qrCode} alt="QR Code para conectar o WhatsApp do restaurante" className="h-full w-full" />
                    </div>
                    <div className="rounded-md border border-border/60 bg-muted/20 p-4 text-sm">
                      <div className="flex items-center gap-2 font-medium text-foreground">
                        <Smartphone className="h-4 w-4 text-primary" /> Escaneie com o celular do restaurante
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Deixe esta tela aberta enquanto o status é atualizado automaticamente. Se o QR expirar, gere um novo código.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border border-dashed border-border/60 bg-muted/20 p-10 text-center">
                    <QrCode className="mx-auto h-8 w-8 text-muted-foreground" />
                    <p className="mt-3 text-sm text-muted-foreground">
                      {isNotPrepared ? "Quando a integração for preparada, o QR aparecerá aqui." : "Nenhum QR gerado no momento."}
                    </p>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-md border border-border/60 bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Número conectado</p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {integration?.connected_phone || integration?.display_phone_number || "Aguardando conexão"}
                    </p>
                  </div>
                  <div className="rounded-md border border-border/60 bg-muted/20 p-4">
                    <p className="text-xs text-muted-foreground">Situação</p>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {isConnected ? "Pronto para enviar mensagens" : "Envios ainda bloqueados"}
                    </p>
                  </div>
                </div>

                {!isConnected && !isNotPrepared && (
                  <Alert>
                    <Lock className="h-4 w-4" />
                    <AlertTitle>Envio protegido</AlertTitle>
                    <AlertDescription>
                      Enquanto o WhatsApp não estiver conectado, o sistema mantém campanhas, conversa manual e automações desabilitadas.
                    </AlertDescription>
                  </Alert>
                )}

                {isConnected && (
                  <Alert>
                    <CheckCircle2 className="h-4 w-4" />
                    <AlertTitle>Integração pronta</AlertTitle>
                    <AlertDescription>
                      O número do restaurante está conectado e o painel já pode operar mensagens e automações com segurança.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
