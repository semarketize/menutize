import { useMemo } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessagesSquare,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Unplug,
  Wifi,
  WifiOff,
} from "lucide-react";

import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { WhatsAppEmbeddedSignup } from "@/components/admin/WhatsAppEmbeddedSignup";

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  try {
    return format(new Date(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return "—";
  }
}

export default function WhatsAppApi() {
  const {
    integration,
    integrationLoading,
    integrationConfigured,
    connectionStatus,
    connectionState,
    connectionStatusLoading,
    connectionStatusRefreshing,
    refreshConnectionStatus,
    generateQr,
    connectOfficial,
    disconnect,
    infoMessage,
    isConnected,
    isWaitingQr,
    qrCodeSrc,
    canGenerateQr,
    connectionError,
    validatedConnectedPhone,
    providerMode,
    zapiSetupState,
    channelConfig,
  } = useWhatsAppIntegration();

  const busy = integrationLoading || connectionStatusLoading;
  const isMetaConnected = providerMode === "meta_cloud" && isConnected;
  const isZapiConnected = providerMode !== "meta_cloud" && isConnected;

  const activeChannelMeta = useMemo(() => {
    if (providerMode === "meta_cloud") {
      return {
        badge: isConnected ? "Meta oficial conectada" : "Meta oficial disponível",
        title: isConnected ? "Canal oficial da Meta ativo" : "Canal oficial da Meta",
        description: isConnected
          ? "Esse restaurante está conectado pelo fluxo oficial da Meta, sem depender de QR de sessão."
          : "Esse caminho conecta a conta oficial do restaurante pela experiência Embedded Signup da Meta.",
      };
    }

    return {
      badge: integrationConfigured ? "Z-API preparada" : "Z-API aguardando preparo",
      title: integrationConfigured ? "Canal por QR Code" : "Canal por QR ainda não preparado",
      description: integrationConfigured
        ? "Esse caminho usa uma instância dedicada da Z-API. Depois que a instância estiver pronta, o restaurante só precisa ler o QR."
        : "A Z-API exige uma instância própria por número. Enquanto a instância não for provisionada, o QR não aparece.",
    };
  }, [integrationConfigured, isConnected, providerMode]);

  const zapiStatusMeta = {
    not_provisioned: {
      badge: "Instância não provisionada",
      title: "Seu canal por QR ainda não foi preparado",
      description: "A Z-API precisa de Instance ID, Client-Token e Token próprios para este restaurante antes de liberar o QR.",
      icon: WifiOff,
    },
    ready_for_qr: {
      badge: "Pronto para gerar QR",
      title: "Instância pronta para leitura",
      description: "A preparação técnica já foi feita. Gere o QR e peça ao restaurante para escanear com o número de atendimento.",
      icon: QrCode,
    },
    pending_qr: {
      badge: "QR aguardando leitura",
      title: "Escaneie o QR com o celular do restaurante",
      description: "Depois da leitura, o painel atualiza automaticamente quando a sessão sincronizar.",
      icon: Smartphone,
    },
    awaiting_sync: {
      badge: "Aguardando sincronização",
      title: "Leitura concluída, aguardando confirmação",
      description: "O provedor já recebeu a leitura e agora está finalizando a sessão do número.",
      icon: Smartphone,
    },
    connected: {
      badge: "Sessão conectada",
      title: "Canal por QR conectado",
      description: "A sessão da Z-API está ativa e pronta para operar o número conectado no painel.",
      icon: Wifi,
    },
    error: {
      badge: "Erro na sessão",
      title: "A Z-API retornou um erro",
      description: "Atualize o status ou gere um novo QR quando a preparação técnica já estiver confirmada.",
      icon: AlertCircle,
    },
  } as const;

  const zapiMeta = zapiStatusMeta[zapiSetupState as keyof typeof zapiStatusMeta] ?? zapiStatusMeta.not_provisioned;
  const ZapiIcon = zapiMeta.icon;

  return (
    <main className="container max-w-7xl space-y-6 py-6">
      <header className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/admin/restaurant" aria-label="Voltar para configurações do restaurante">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-foreground">WhatsApp do restaurante</h1>
          <p className="text-sm text-muted-foreground">
            Escolha entre conexão rápida por QR com Z-API ou conexão oficial da Meta, com estados claros para cada caminho.
          </p>
        </div>
      </header>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="space-y-3">
            <Badge variant={providerMode === "meta_cloud" ? "default" : "secondary"}>
              <MessagesSquare className="mr-1 h-3.5 w-3.5" />
              {activeChannelMeta.badge}
            </Badge>
            <div>
              <CardTitle>{activeChannelMeta.title}</CardTitle>
              <CardDescription className="mt-1 leading-6">{activeChannelMeta.description}</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <StatusLine label="Provedor ativo" value={providerMode === "meta_cloud" ? "Meta oficial" : "Z-API / QR Code"} />
            <StatusLine label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} />
            <StatusLine
              label="Última atualização"
              value={formatDateTime(connectionStatus?.integration?.last_status_at || integration?.last_status_at || integration?.last_synced_at)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Como funciona a Z-API</CardTitle>
            <CardDescription>
              Cada número precisa de uma instância própria. O QR só aparece depois que essa instância for preparada para o restaurante.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>• Instância própria por número.</p>
            <p>• Fluxo rápido para operação via QR.</p>
            <p>• Exige preparo técnico antes do primeiro QR.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Como funciona a Meta oficial</CardTitle>
            <CardDescription>
              O restaurante autentica a própria conta Business no fluxo oficial da Meta, sem depender de sessão por QR da Z-API.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>• Fluxo oficial Embedded Signup.</p>
            <p>• Melhor caminho para escala e automações oficiais.</p>
            <p>• Exige conta Business válida e configuração da Meta.</p>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.05fr,0.95fr]">
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-3">
                <Badge
                  variant={zapiSetupState === "error" ? "destructive" : zapiSetupState === "connected" ? "default" : "secondary"}
                  className={cn(zapiSetupState === "connected" && "border-transparent")}
                >
                  <ZapiIcon className="mr-1 h-3.5 w-3.5" />
                  {zapiMeta.badge}
                </Badge>
                <div className="space-y-1">
                  <CardTitle>Conexão rápida por QR (Z-API)</CardTitle>
                  <CardDescription className="max-w-2xl text-sm leading-6">
                    {zapiMeta.description}
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => refreshConnectionStatus()} disabled={connectionStatusLoading}>
                  <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} />
                  Atualizar status
                </Button>

                {!isMetaConnected && !isZapiConnected && (
                  <Button onClick={() => generateQr.mutate()} disabled={!canGenerateQr}>
                    {generateQr.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                    {qrCodeSrc ? "Gerar novo QR" : "Gerar QR"}
                  </Button>
                )}

                {(integrationConfigured || providerMode === "meta_cloud") && (
                  <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                    {disconnect.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
                    Desconectar
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {busy ? (
              <div className="grid gap-4 md:grid-cols-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                <MetricCard label="Status do canal" value={zapiMeta.badge} hint={zapiMeta.title} />
                <MetricCard label="Instância preparada" value={integrationConfigured ? "Sim" : "Não"} hint="A Z-API só libera QR depois desse preparo" />
                <MetricCard label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} hint="Só aparece depois da confirmação do provedor" />
              </div>
            )}

            {zapiSetupState === "not_provisioned" ? (
              <Alert>
                <ShieldCheck className="h-4 w-4" />
                <AlertTitle>O QR não nasce sozinho no modelo Z-API</AlertTitle>
                <AlertDescription>
                  Neste projeto, o fluxo por QR depende de uma instância própria por restaurante. Quando a equipe técnica preparar a instância, este painel muda para “Pronto para gerar QR”.
                </AlertDescription>
              </Alert>
            ) : isZapiConnected ? (
              <div className="space-y-4 rounded-md border border-border bg-muted/10 p-5">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-primary/10 p-2 text-primary">
                    <Wifi className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">Conexão concluída</p>
                    <p className="text-sm text-muted-foreground">A sessão por QR já está ativa para o número do restaurante.</p>
                  </div>
                </div>
                <div className="rounded-md border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">Número validado</p>
                  <p className="mt-1 text-base font-semibold text-foreground">{validatedConnectedPhone || "Conectado"}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Conectado em {formatDateTime(connectionStatus?.integration?.connected_at || integration?.connected_at)}
                  </p>
                </div>
              </div>
            ) : qrCodeSrc ? (
              <div className="space-y-4">
                <div className="mx-auto w-full max-w-[320px] rounded-md border border-border bg-background p-4">
                  <img src={qrCodeSrc} alt="QR Code para conectar o WhatsApp do restaurante" className="h-full w-full" />
                </div>
                <div className="rounded-md border border-border bg-muted/10 p-4">
                  <p className="text-sm font-medium text-foreground">Como conectar</p>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                    <li>Abra o WhatsApp no celular do restaurante.</li>
                    <li>Escaneie este QR Code com o número que será usado no atendimento.</li>
                    <li>Aguarde o painel mudar para <strong className="text-foreground">Sessão conectada</strong>.</li>
                  </ol>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-border bg-muted/10 p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <QrCode className="h-6 w-6" />
                </div>
                <p className="mt-4 text-sm font-medium text-foreground">Nenhum QR disponível no momento</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {integrationConfigured
                    ? "A instância já está pronta. Gere o QR quando o restaurante estiver com o celular em mãos."
                    : "Primeiro a instância precisa ser provisionada. Depois disso o QR aparece normalmente aqui."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Badge variant={providerMode === "meta_cloud" ? "default" : "secondary"}>
                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                Meta oficial
              </Badge>
            </div>
            <CardTitle>Conexão oficial pela Meta</CardTitle>
            <CardDescription>
              Ideal quando o restaurante quer operar pelo canal oficial. Não depende da preparação de instância da Z-API.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isMetaConnected ? (
              <div className="space-y-4 rounded-md border border-border bg-muted/10 p-5">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-primary/10 p-2 text-primary">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">Canal oficial conectado</p>
                    <p className="text-sm text-muted-foreground">
                      O restaurante já vinculou o número oficial pela Meta e não depende mais do fluxo por QR.
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <MetricCard label="Número oficial" value={validatedConnectedPhone || "Confirmado pela Meta"} hint="Identificação devolvida pela plataforma oficial" />
                  <MetricCard label="Última sincronização" value={formatDateTime(integration?.last_synced_at || integration?.connected_at)} hint="Estado atual do canal oficial" />
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-md border border-border bg-muted/10 p-4 text-sm text-muted-foreground">
                  <p className="font-medium text-foreground">O que o restaurante precisa fazer</p>
                  <ul className="mt-3 list-disc space-y-2 pl-5">
                    <li>Entrar com a conta que administra o WhatsApp Business da empresa.</li>
                    <li>Selecionar ou cadastrar o número oficial.</li>
                    <li>Concluir a verificação até a tela final da Meta.</li>
                  </ul>
                </div>

                <WhatsAppEmbeddedSignup
                  onConnected={(payload) => connectOfficial.mutate(payload)}
                  isConnecting={connectOfficial.isPending}
                />
              </>
            )}

            {channelConfig?.meta?.enabled === false && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Meta oficial indisponível</AlertTitle>
                <AlertDescription>
                  A configuração pública da Meta ainda não está completa neste ambiente. Complete a configuração antes de usar o fluxo oficial.
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      </section>

      {connectionError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Último erro da conexão</AlertTitle>
          <AlertDescription>{connectionError}</AlertDescription>
        </Alert>
      )}

      {infoMessage && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Status confirmado</AlertTitle>
          <AlertDescription>{infoMessage}</AlertDescription>
        </Alert>
      )}

      <Alert>
        <ExternalLink className="h-4 w-4" />
        <AlertTitle>Resumo da arquitetura atual</AlertTitle>
        <AlertDescription>
          Z-API continua exigindo uma instância própria por número. A Meta oficial não usa QR desse tipo. Agora o painel mostra esses dois caminhos separadamente para evitar bloqueios sem contexto.
        </AlertDescription>
      </Alert>
    </main>
  );
}

function MetricCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-md border border-border bg-muted/10 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function StatusLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/10 px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium text-foreground">{value}</span>
    </div>
  );
}
