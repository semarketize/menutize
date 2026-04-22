import { useMemo } from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  QrCode,
  RefreshCw,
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

function formatDateTime(value?: string | null) {
  if (!value) return "—";
  try {
    return format(new Date(value), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });
  } catch {
    return "—";
  }
}

function cleanBase64(base64String: string) {
  let cleaned = base64String.trim().replace(/^"+|"+$/g, "");

  if (cleaned.startsWith("data:")) {
    const commaIndex = cleaned.indexOf(",");
    if (commaIndex >= 0) {
      cleaned = cleaned.slice(commaIndex + 1);
    }
  }

  return cleaned.replace(/\s/g, "");
}

function normalizeQrCode(value?: string | null) {
  if (!value) return null;

  const unwrapQrValue = (input: string): string | null => {
    const trimmed = input.trim().replace(/^"+|"+$/g, "");

    if (!trimmed) return null;

    if (trimmed.includes('{"value":') || trimmed.includes('{"qr_code_base64":')) {
      const jsonStart = trimmed.indexOf("{");
      if (jsonStart >= 0) {
        return unwrapQrValue(trimmed.slice(jsonStart));
      }
    }

    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed) as {
          value?: string;
          qr_code_base64?: string;
          data?: string;
        };

        const nestedValue = parsed?.qr_code_base64 || parsed?.value || parsed?.data;
        return typeof nestedValue === "string" ? unwrapQrValue(nestedValue) : null;
      } catch {
        return null;
      }
    }

    if (trimmed.includes("data:image")) {
      const dataUriIndex = trimmed.indexOf("data:image");
      const dataUri = trimmed.slice(dataUriIndex);
      const base64 = cleanBase64(dataUri);
      return base64 ? `data:image/png;base64,${base64}` : null;
    }

    const base64 = cleanBase64(trimmed);
    return base64 ? `data:image/png;base64,${base64}` : null;
  };

  try {
    return unwrapQrValue(value);
  } catch {
    return null;
  }
}

type OnboardingState = "connect" | "waiting_qr" | "connected" | "error";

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
    infoMessage,
    isConnected,
  } = useWhatsAppIntegration();

  const qrCode = normalizeQrCode(connectionStatus?.qr_code_base64 || integration?.qr_code_base64 || null);
  const connectedPhone = connectionStatus?.device?.phone
    || connectionStatus?.device?.phoneNumber
    || connectionStatus?.device?.number
    || integration?.display_phone_number
    || integration?.connected_phone
    || null;

  const onboardingState = useMemo<OnboardingState>(() => {
    if (connectionStatus?.connection_status === "error") return "error";
    if (isConnected || connectionStatus?.connection_status === "connected") return "connected";
    if (qrCode || connectionStatus?.connection_status === "pending_qr" || connectionStatus?.connection_status === "awaiting_sync") {
      return "waiting_qr";
    }
    return "connect";
  }, [connectionStatus?.connection_status, isConnected, qrCode]);

  const stateMeta = {
    connect: {
      badge: "Conectar",
      title: "Conecte o WhatsApp do restaurante",
      description: integrationConfigured
        ? "Gere o QR Code para o dono do restaurante escanear com o número que será usado no atendimento."
        : "A integração precisa estar preparada antes do QR ser liberado para o restaurante.",
      icon: QrCode,
    },
    waiting_qr: {
      badge: "Aguardando QR",
      title: "Escaneie o QR Code com o WhatsApp do restaurante",
      description: "Assim que o celular concluir a leitura e a sessão sincronizar, o painel mudará automaticamente para conectado.",
      icon: Smartphone,
    },
    connected: {
      badge: "Conectado",
      title: "WhatsApp conectado com sucesso",
      description: "A sessão está ativa e pronta para o restaurante operar o número conectado aqui no painel.",
      icon: CheckCircle2,
    },
    error: {
      badge: "Erro",
      title: "Houve um problema na conexão",
      description: "Atualize o status ou gere um novo QR para restabelecer a sessão do restaurante.",
      icon: AlertCircle,
    },
  } satisfies Record<OnboardingState, { badge: string; title: string; description: string; icon: typeof QrCode }>;

  const currentMeta = stateMeta[onboardingState];
  const StateIcon = currentMeta.icon;

  const steps = [
    {
      label: "Preparar conexão",
      done: integrationConfigured,
      active: onboardingState === "connect" && integrationConfigured,
    },
    {
      label: "Ler QR Code",
      done: onboardingState === "connected",
      active: onboardingState === "waiting_qr",
    },
    {
      label: "Sessão conectada",
      done: onboardingState === "connected",
      active: onboardingState === "connected",
    },
  ];

  const busy = integrationLoading || connectionStatusLoading;

  return (
    <main className="container max-w-6xl space-y-6 py-6">
      <header className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/admin/restaurant" aria-label="Voltar para configurações do restaurante">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl font-bold text-foreground">WhatsApp do restaurante</h1>
          <p className="text-sm text-muted-foreground">
            Conexão guiada por QR Code para o dono do restaurante entrar com o próprio número.
          </p>
        </div>
      </header>

      <section className="grid gap-6 xl:grid-cols-[1.2fr,0.8fr]">
        <Card className="border-border/60">
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-3">
                <Badge
                  variant={onboardingState === "error" ? "destructive" : onboardingState === "connected" ? "default" : "secondary"}
                  className={cn(onboardingState === "connected" && "border-transparent bg-success text-success-foreground")}
                >
                  <StateIcon className="mr-1 h-3.5 w-3.5" />
                  {currentMeta.badge}
                </Badge>
                <div className="space-y-1">
                  <CardTitle className="text-2xl">{currentMeta.title}</CardTitle>
                  <CardDescription className="max-w-2xl text-sm leading-6">
                    {currentMeta.description}
                  </CardDescription>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => refreshConnectionStatus()}
                  disabled={connectionStatusLoading}
                >
                  <RefreshCw className={cn("mr-2 h-4 w-4", connectionStatusRefreshing && "animate-spin")} />
                  Atualizar status
                </Button>

                {onboardingState !== "connected" && (
                  <Button
                    onClick={() => generateQr.mutate()}
                    disabled={generateQr.isPending || !integrationConfigured}
                  >
                    {generateQr.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                    {qrCode ? "Gerar novo QR" : "Gerar QR"}
                  </Button>
                )}

                {integrationConfigured && (
                  <Button
                    variant="destructive"
                    onClick={() => disconnect.mutate()}
                    disabled={disconnect.isPending}
                  >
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
                <StatusCard
                  label="Status da sessão"
                  value={currentMeta.badge}
                  hint={onboardingState === "connected" ? "Sessão ativa" : onboardingState === "waiting_qr" ? "Aguardando leitura" : onboardingState === "error" ? "Precisa de atenção" : "Pronto para iniciar"}
                />
                <StatusCard
                  label="Número conectado"
                  value={connectedPhone || "Ainda não validado"}
                  hint={connectedPhone ? "Retornado pela sessão" : "Só aparece depois da conexão"}
                />
                <StatusCard
                  label="Última atualização"
                  value={formatDateTime(connectionStatus?.integration?.last_status_at || integration?.last_status_at || integration?.last_synced_at)}
                  hint="Sincronização mais recente"
                />
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-3">
              {steps.map((step, index) => (
                <div
                  key={step.label}
                  className={cn(
                    "rounded-md border p-4 transition-colors",
                    step.active ? "border-primary bg-primary/5" : "border-border bg-muted/10",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        "flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold",
                        step.done || step.active ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {step.done ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{step.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {step.done ? "Concluído" : step.active ? "Etapa atual" : "Aguardando"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base">Onboarding por QR</CardTitle>
            <CardDescription>
              O restaurante só precisa escanear o QR e aguardar a confirmação de conexão.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {busy ? (
              <div className="space-y-3">
                <Skeleton className="mx-auto h-[280px] w-[280px]" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : onboardingState === "connected" ? (
              <div className="space-y-4 rounded-md border border-success/30 bg-success/10 p-5">
                <div className="flex items-start gap-3">
                  <div className="rounded-full bg-success/15 p-2 text-success">
                    <Wifi className="h-5 w-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">Conexão concluída</p>
                    <p className="text-sm text-muted-foreground">
                      O número do restaurante já está ativo nesta sessão.
                    </p>
                  </div>
                </div>

                <div className="rounded-md border border-border bg-background p-4">
                  <p className="text-xs text-muted-foreground">Número validado</p>
                  <p className="mt-1 text-base font-semibold text-foreground">{connectedPhone || "Conectado"}</p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Conectado em {formatDateTime(connectionStatus?.integration?.connected_at || integration?.connected_at)}
                  </p>
                </div>
              </div>
            ) : qrCode ? (
              <div className="space-y-4">
                <div className="mx-auto w-full max-w-[320px] rounded-md border border-border bg-background p-4">
                  <img src={qrCode} alt="QR Code para conectar o WhatsApp do restaurante" className="h-full w-full" />
                </div>
                <div className="rounded-md border border-border bg-muted/10 p-4">
                  <p className="text-sm font-medium text-foreground">Como conectar</p>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
                    <li>Abra o WhatsApp no celular do restaurante.</li>
                    <li>Escaneie este QR Code com o número que será usado no atendimento.</li>
                    <li>Aguarde o painel mudar para <strong className="text-foreground">Conectado</strong>.</li>
                  </ol>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-border bg-muted/10 p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <QrCode className="h-6 w-6" />
                </div>
                <p className="mt-4 text-sm font-medium text-foreground">Nenhum QR gerado ainda</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Clique em <strong className="text-foreground">Gerar QR</strong> para iniciar a conexão do número do restaurante.
                </p>

                <div className="mt-5 flex justify-center">
                  <Button
                    onClick={() => generateQr.mutate()}
                    disabled={generateQr.isPending || !integrationConfigured}
                  >
                    {generateQr.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <QrCode className="mr-2 h-4 w-4" />}
                    Gerar QR
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      {connectionStatus?.last_error && onboardingState === "error" && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Erro na conexão</AlertTitle>
          <AlertDescription>{connectionStatus.last_error}</AlertDescription>
        </Alert>
      )}

      {infoMessage && onboardingState === "connected" && (
        <Alert>
          <CheckCircle2 className="h-4 w-4" />
          <AlertTitle>Conexão confirmada</AlertTitle>
          <AlertDescription>{infoMessage}</AlertDescription>
        </Alert>
      )}

      {!integrationConfigured && !busy && (
        <Alert>
          <WifiOff className="h-4 w-4" />
          <AlertTitle>Integração ainda não preparada</AlertTitle>
          <AlertDescription>
            O QR só aparece depois que a instância for preparada com as credenciais da integração.
          </AlertDescription>
        </Alert>
      )}
    </main>
  );
}

function StatusCard({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-md border border-border bg-muted/10 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}
