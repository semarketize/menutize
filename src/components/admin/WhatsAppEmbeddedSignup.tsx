import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Botão "Conectar com Facebook" — abre o popup oficial do Embedded Signup da Meta.
 * Quando o usuário conclui, o Facebook devolve um `code` + dispara um postMessage
 * com `waba_id` + `phone_number_id`. Encaminhamos os 3 valores para a edge function
 * `whatsapp-exchange-code` que troca por um access token de longa duração.
 */

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

interface Props {
  onConnected: (vars: { code: string; waba_id: string; phone_number_id: string }) => void;
  isConnecting?: boolean;
  onConfigLoaded?: (config: { app_id: string; config_id: string; graph_version: string; origin: string }) => void;
}

type PendingAuthResponse = {
  code: string;
  receivedAt: number;
};

let sdkLoadingPromise: Promise<void> | null = null;
const META_COMPLETION_TIMEOUT_MS = 120000;

function loadFacebookSdk(appId: string, graphVersion: string): Promise<void> {
  if (window.FB) return Promise.resolve();
  if (sdkLoadingPromise) return sdkLoadingPromise;

  sdkLoadingPromise = new Promise((resolve, reject) => {
    window.fbAsyncInit = () => {
      window.FB.init({
        appId,
        autoLogAppEvents: true,
        cookie: true,
        xfbml: true,
        version: graphVersion,
      });
      resolve();
    };
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => reject(new Error("Falha ao carregar SDK do Facebook"));
    document.body.appendChild(script);
  });

  return sdkLoadingPromise;
}

export function WhatsAppEmbeddedSignup({ onConnected, isConnecting, onConfigLoaded }: Props) {
  const [config, setConfig] = useState<{ app_id: string; config_id: string; graph_version: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [diagnosticMessage, setDiagnosticMessage] = useState<string | null>(null);
  const sessionDataRef = useRef<{ waba_id?: string; phone_number_id?: string }>({});
  const pendingAuthRef = useRef<PendingAuthResponse | null>(null);
  const missingIdsTimeoutRef = useRef<number | null>(null);
  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const isEditorOrigin = currentOrigin.includes("lovableproject.com");

  const clearMissingIdsTimeout = () => {
    if (missingIdsTimeoutRef.current) {
      window.clearTimeout(missingIdsTimeoutRef.current);
      missingIdsTimeoutRef.current = null;
    }
  };

  const flushConnectionIfReady = () => {
    const pending = pendingAuthRef.current;
    const { waba_id, phone_number_id } = sessionDataRef.current;

    if (!pending?.code || !waba_id || !phone_number_id) return false;

    clearMissingIdsTimeout();
    pendingAuthRef.current = null;
    setDiagnosticMessage(null);
    console.info("[WhatsApp Embedded Signup] Dados completos recebidos", {
      origin: window.location.origin,
      hasCode: true,
      hasWabaId: Boolean(waba_id),
      hasPhoneNumberId: Boolean(phone_number_id),
    });
    onConnected({
      code: pending.code,
      waba_id,
      phone_number_id,
    });
    return true;
  };

  // Busca app_id + config_id da edge function pública
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("whatsapp-config", { body: {} });
        if (error) throw error;
        if (!mounted) return;
        if (!data?.app_id || !data?.config_id) {
          throw new Error("Configuração da Meta incompleta no servidor");
        }
        setConfig({
          app_id: data.app_id,
          config_id: data.config_id,
          graph_version: data.graph_version || "v25.0",
        });
        onConfigLoaded?.({
          app_id: data.app_id,
          config_id: data.config_id,
          graph_version: data.graph_version || "v25.0",
          origin: window.location.origin,
        });
        console.info("[WhatsApp Embedded Signup] Config carregada", {
          origin: window.location.origin,
          app_id: data.app_id,
          config_id: data.config_id,
          graph_version: data.graph_version || "v25.0",
        });
        await loadFacebookSdk(data.app_id, data.graph_version || "v25.0");
      } catch (e: any) {
        setDiagnosticMessage("Não foi possível carregar a configuração pública da Meta para este ambiente.");
        toast.error("Não foi possível carregar o conector da Meta: " + (e?.message || ""));
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Listener do postMessage do Embedded Signup (carrega waba_id + phone_number_id)
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (!event.origin.endsWith("facebook.com")) return;
      try {
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
        console.info("[WhatsApp Embedded Signup] postMessage recebido", {
          origin: event.origin,
          event: payload?.event,
          hasWabaId: Boolean(payload?.data?.waba_id),
          hasPhoneNumberId: Boolean(payload?.data?.phone_number_id),
        });
        if (payload?.event === "FINISH" && payload?.data) {
          sessionDataRef.current = {
            waba_id: payload.data.waba_id,
            phone_number_id: payload.data.phone_number_id,
          };
          flushConnectionIfReady();
        }
        if (payload?.event === "CANCEL") {
          sessionDataRef.current = {};
          pendingAuthRef.current = null;
          clearMissingIdsTimeout();
        }
      } catch {
        // não-JSON, ignora
      }
    };
    window.addEventListener("message", handler);
    return () => {
      clearMissingIdsTimeout();
      window.removeEventListener("message", handler);
    };
  }, []);

  const handleClick = () => {
    if (!config || !window.FB) {
      toast.error("Conector ainda não está pronto, aguarde alguns segundos");
      return;
    }
    setDiagnosticMessage(null);
    setOpening(true);
    sessionDataRef.current = {};

    try {
      window.FB.login(
        (response: any) => {
          setOpening(false);
          console.info("[WhatsApp Embedded Signup] Resposta do FB.login", {
            origin: window.location.origin,
            status: response?.status,
            hasCode: Boolean(response?.authResponse?.code),
          });
          if (response?.authResponse?.code) {
            pendingAuthRef.current = {
              code: response.authResponse.code,
              receivedAt: Date.now(),
            };
            if (flushConnectionIfReady()) return;

            clearMissingIdsTimeout();
            setDiagnosticMessage("Login confirmado. Agora conclua a seleção e a verificação do número na janela da Meta. Em alguns navegadores a Meta abre um popup; em outros, abre uma nova aba — isso é normal no fluxo oficial.");
            missingIdsTimeoutRef.current = window.setTimeout(() => {
              if (flushConnectionIfReady()) return;
              setDiagnosticMessage("A autenticação foi autorizada, mas a Meta ainda não devolveu os dados finais do número. Volte para a janela/aba da Meta e finalize todo o assistente: escolher a empresa, selecionar ou cadastrar o número, validar o número e confirmar a conclusão.");
              toast.error("Faltou concluir a seleção e confirmação do número na Meta.");
            }, META_COMPLETION_TIMEOUT_MS);
            return;
          }

          if (response?.status === "unknown") {
            setDiagnosticMessage("O popup foi fechado ou a conexão foi cancelada antes da conclusão do fluxo.");
            toast.info("Conexão cancelada");
            return;
          }

          const originHint = isEditorOrigin
            ? `O teste atual está rodando dentro do editor em ${currentOrigin}; esse domínio também precisa estar liberado na Meta ou o fluxo deve ser testado pelo link publicado/preview compartilhável.`
            : `Garanta que o domínio ${currentOrigin} esteja liberado exatamente como aparece no navegador.`;
          setDiagnosticMessage(`A Meta recusou a abertura do fluxo para o app ${config.app_id}. ${originHint} Confira também se o config_id ${config.config_id} foi criado como WhatsApp Embedded Signup e no mesmo app do JSSDK.`);
          toast.error("A Meta recusou esta configuração do Embedded Signup.");
        },
        {
          config_id: config.config_id,
          display: "popup",
          response_type: "code",
          override_default_response_type: true,
          extras: { setup: {} },
        },
      );
    } catch (error: any) {
      setOpening(false);
      const message = error?.message || "Erro desconhecido ao abrir o popup da Meta.";
      const originHint = isEditorOrigin
        ? `O domínio atual do editor é ${currentOrigin}. Se ele não estiver liberado no app da Meta, o JSSDK falha antes mesmo do login abrir.`
        : `Confirme que o domínio ${currentOrigin} está exatamente cadastrado nos domínios permitidos do SDK.`;
      setDiagnosticMessage(`${message} ${originHint}`);
      toast.error("Falha ao abrir o popup da Meta.");
    }
  };

  return (
    <div className="space-y-3">
      <Button
        onClick={handleClick}
        disabled={loading || opening || isConnecting || !config}
        size="lg"
        className="w-full"
      >
        {loading ? (
          <>
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Carregando…
          </>
        ) : opening || isConnecting ? (
          <>
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            {isConnecting ? "Salvando conexão…" : "Aguardando Facebook…"}
          </>
        ) : (
          <>
            <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
            Conectar com Facebook
          </>
        )}
      </Button>

      {diagnosticMessage && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-left text-xs text-destructive">
          {diagnosticMessage}
        </div>
      )}

      {!diagnosticMessage && !loading && (
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-left text-xs text-muted-foreground">
          Ao clicar, a Meta pode abrir um popup ou uma nova aba para o assistente oficial. A conexão só termina depois que o restaurante escolhe e confirma o número dele até a tela final.
        </div>
      )}

      {isEditorOrigin && !diagnosticMessage && (
        <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-left text-xs text-foreground">
          Este teste está rodando dentro do editor em <span className="font-mono break-all">{currentOrigin}</span>. Se esse domínio não estiver liberado na Meta, o popup pode falhar mesmo com o app e o config_id corretos.
        </div>
      )}
    </div>
  );
}