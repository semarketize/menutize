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
  Inbox,
  Send as SendIcon,
  Settings as SettingsIcon,
} from "lucide-react";

import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { useRestaurant } from "@/hooks/useRestaurant";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { WhatsAppInbox } from "@/components/admin/whatsapp/WhatsAppInbox";
import { WhatsAppAutomaticMessages } from "@/components/admin/whatsapp/WhatsAppAutomaticMessages";

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  try {
    return format(new Date(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return "—";
  }
}

const zapiStatusMeta = {
  not_configured: {
    badge: "Instância não preparada",
    title: "A equipe técnica ainda precisa provisionar a instância",
    description: "Cada restaurante recebe uma instância própria na central de provisionamento. Assim que ela for salva para esta unidade, o QR é liberado aqui.",
    icon: WifiOff,
  },
  ready_for_qr: {
    badge: "Pronto para gerar QR",
    title: "A instância está pronta para leitura",
    description: "As credenciais da Z-API já foram preparadas. Se a sessão foi encerrada fora do painel, este estado confirma que a unidade já pode gerar um novo QR.",
    icon: QrCode,
  },
  pending_qr: {
    badge: "QR aguardando leitura",
    title: "Escaneie o QR com o celular do restaurante",
    description: "Abra o WhatsApp do número de atendimento e faça a leitura para concluir a conexão.",
    icon: Smartphone,
  },
  awaiting_sync: {
    badge: "Aguardando sincronização",
    title: "Leitura concluída, aguardando confirmação",
    description: "O QR já foi lido e a Z-API está finalizando a sincronização da sessão.",
    icon: Smartphone,
  },
  connected: {
    badge: "Sessão conectada",
    title: "WhatsApp conectado com sucesso",
    description: "A sessão da Z-API está ativa e pronta para automações e atendimento deste restaurante.",
    icon: Wifi,
  },
  error: {
    badge: "Erro na conexão",
    title: "A Z-API retornou um erro",
    description: "Atualize o status ou gere um novo QR depois de validar a instância com o superadministrador.",
    icon: AlertCircle,
  },
} as const;

export default function WhatsAppApi() {
  const { restaurant } = useRestaurant();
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
    infoMessage,
    isConnected,
    qrCodeSrc,
    canGenerateQr,
    connectionError,
    validatedConnectedPhone,
    zapiSetupState,
    isExternallyDisconnected,
  } = useWhatsAppIntegration({ pollConnection: true });

  const busy = integrationLoading || connectionStatusLoading;
  const statusMeta = zapiStatusMeta[zapiSetupState as keyof typeof zapiStatusMeta] ?? zapiStatusMeta.not_configured;
  const StatusIcon = statusMeta.icon;

  // Connected state: inbox-first layout
  if (isConnected && restaurant?.id) {
    return (
      <main className="container max-w-7xl space-y-6 py-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" asChild>
              <Link to="/admin/restaurant" aria-label="Voltar para configurações do restaurante">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <div className="space-y-1">
              <h1 className="text-2xl font-bold text-foreground">WhatsApp do restaurante</h1>
              <p className="text-sm text-muted-foreground">
                Conectado em {validatedConnectedPhone || "número validado"}. Gerencie conversas, automáticas e a sessão.
              </p>
            </div>
          </div>
          <Badge variant="default" className="gap-1">
            <Wifi className="h-3.5 w-3.5" /> Sessão conectada
          </Badge>
        </header>

        <Tabs defaultValue="inbox" className="space-y-4">
          <TabsList>
            <TabsTrigger value="inbox" className="gap-2">
              <Inbox className="h-4 w-4" /> Conversas
            </TabsTrigger>
            <TabsTrigger value="auto" className="gap-2">
              <SendIcon className="h-4 w-4" /> Mensagens automáticas
            </TabsTrigger>
            <TabsTrigger value="status" className="gap-2">
              <SettingsIcon className="h-4 w-4" /> Status da conexão
            </TabsTrigger>
          </TabsList>

          <TabsContent value="inbox">
            <WhatsAppInbox restaurantId={restaurant.id} />
          </TabsContent>

          <TabsContent value="auto">
            <WhatsAppAutomaticMessages restaurantId={restaurant.id} />
          </TabsContent>

          <TabsContent value="status">
            <Card>
              <CardHeader className="space-y-3">
                <Badge variant="default" className="w-fit gap-1">
                  <Wifi className="h-3.5 w-3.5" /> {statusMeta.badge}
                </Badge>
                <CardTitle>Sessão Z-API</CardTitle>
                <CardDescription>
                  Painel técnico da conexão. Use para diagnosticar quedas ou trocar o número conectado.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-3">
                  <StatusLine label="Número conectado" value={validatedConnectedPhone || "—"} />
                  <StatusLine label="Conectado em" value={formatDateTime(connectionStatus?.integration?.connected_at || integration?.connected_at)} />
                  <StatusLine label="Último sync" value={formatDateTime(integration?.last_synced_at)} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => refreshConnectionStatus()} disabled={connectionStatusLoading}>
                    <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} />
                    Atualizar status
                  </Button>
                  <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
                    {disconnect.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Unplug className="mr-2 h-4 w-4" />}
                    Desconectar
                  </Button>
                </div>
                {connectionError && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertTitle>Último erro reportado</AlertTitle>
                    <AlertDescription>{connectionError}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    );
  }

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
            Este canal opera por restaurante: a central de provisionamento prepara a instância e esta tela fica responsável só pelo QR e pelo status da sessão.
          </p>
        </div>
      </header>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="space-y-3">
            <Badge variant="secondary">
              <MessagesSquare className="mr-1 h-3.5 w-3.5" />
              Canal Z-API
            </Badge>
            <div>
              <CardTitle>Fluxo único por QR Code</CardTitle>
              <CardDescription className="mt-1 leading-6">
                O restaurante não configura credenciais. Quando a instância estiver pronta, esta tela libera o QR para leitura.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <StatusLine label="Provedor" value="Z-API" />
            <StatusLine label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} />
            <StatusLine
              label="Última atualização"
              value={formatDateTime(connectionStatus?.integration?.last_status_at || integration?.last_status_at || integration?.last_synced_at)}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Como este fluxo funciona</CardTitle>
            <CardDescription>
              Cada número precisa de uma instância própria na Z-API antes da geração do QR.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>• O superadministrador prepara Instance ID, Client-Token e Token.</p>
            <p>• O restaurante abre esta tela e gera o QR quando a instância já estiver pronta.</p>
            <p>• Depois da leitura, a sessão passa a operar normalmente.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">O que o restaurante precisa fazer</CardTitle>
            <CardDescription>
              Aqui o foco é só a leitura do QR e o acompanhamento do status da sessão.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>• Aguardar a instância ser preparada.</p>
            <p>• Gerar o QR quando o celular estiver disponível.</p>
            <p>• Escanear e aguardar a confirmação de conexão.</p>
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
                  <StatusIcon className="mr-1 h-3.5 w-3.5" />
                  {statusMeta.badge}
                </Badge>
                <div className="space-y-1">
                  <CardTitle>Conexão Z-API</CardTitle>
                  <CardDescription className="max-w-2xl text-sm leading-6">
                    {statusMeta.description}
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => refreshConnectionStatus()} disabled={connectionStatusLoading}>
                  <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} />
                  Atualizar status
                </Button>

                {!isConnected && (
                  <Button onClick={() => generateQr.mutate()} disabled={!canGenerateQr}>
                    {generateQr.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                    {qrCodeSrc ? "Gerar novo QR" : "Gerar QR"}
                  </Button>
                )}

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
            {busy ? (
              <div className="grid gap-4 md:grid-cols-3">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-3">
                <MetricCard label="Status do canal" value={statusMeta.badge} hint={statusMeta.title} />
                <MetricCard label="Instância preparada" value={integrationConfigured ? "Sim" : "Não"} hint="A geração do QR só é liberada após esse preparo" />
                <MetricCard label="Número conectado" value={validatedConnectedPhone || "Ainda não validado"} hint="Aparece depois da confirmação do provedor" />
              </div>
            )}

            {zapiSetupState === "not_configured" ? (
              <Alert>
                <ShieldCheck className="h-4 w-4" />
                <AlertTitle>Instância ainda não preparada</AlertTitle>
                <AlertDescription>
                  O QR fica indisponível até o superadministrador cadastrar a instância Z-API deste restaurante. Depois disso, o botão de gerar QR é liberado automaticamente.
                </AlertDescription>
              </Alert>
            ) : isExternallyDisconnected ? (
              <Alert>
                <ShieldCheck className="h-4 w-4" />
                <AlertTitle>Sessão encerrada fora do painel</AlertTitle>
                <AlertDescription>
                  A instância continua provisionada e sincronizada com a Z-API. Gere um novo QR para reconectar o número desta unidade.
                </AlertDescription>
              </Alert>
            ) : isConnected ? (
              <div className="space-y-4 rounded-md border border-border bg-muted/10 p-5">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-primary/10 p-2 text-primary">
                    <Wifi className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">Conexão concluída</p>
                    <p className="text-sm text-muted-foreground">A sessão da Z-API já está ativa para o número de atendimento deste restaurante.</p>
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
                    <li>Escaneie o QR Code com o número que será usado no atendimento.</li>
                    <li>Aguarde o painel mudar para <strong className="text-foreground">Sessão conectada</strong> após a nova sincronização.</li>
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
                    : "Primeiro o superadministrador precisa preparar a instância. Depois disso o QR aparece normalmente aqui."}
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <Badge variant="secondary" className="w-fit">
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              Operação centralizada
            </Badge>
            <CardTitle>Preparo feito pelo superadministrador</CardTitle>
            <CardDescription>
              As credenciais técnicas ficam fora desta tela. Aqui o restaurante vê só o que importa para ler o QR e acompanhar o status.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-md border border-border bg-muted/10 p-4 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">Sequência operacional</p>
              <ul className="mt-3 list-disc space-y-2 pl-5">
                <li>Superadministrador prepara a instância Z-API.</li>
                <li>Esta tela libera o botão de gerar QR.</li>
                <li>O restaurante escaneia o QR e a sessão fica ativa.</li>
              </ul>
            </div>

            <div className="grid gap-3">
              <StatusLine label="Instância preparada" value={integrationConfigured ? "Sim" : "Não"} />
              <StatusLine label="Status atual" value={statusMeta.badge} />
              <StatusLine label="Último sync" value={formatDateTime(integration?.last_synced_at)} />
            </div>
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
        <AlertTitle>Arquitetura atual</AlertTitle>
        <AlertDescription>
          O produto está operando somente com Z-API neste módulo: superadministrador prepara a instância, restaurante gera QR, escaneia e conecta.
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
