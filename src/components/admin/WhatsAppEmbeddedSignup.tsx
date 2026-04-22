import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, CircleCheckBig, AlertTriangle, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  createInitialWhatsAppSignupState,
  type WhatsAppEmbeddedSignupState,
  type WhatsAppConnectionStep,
  type WhatsAppFlowStatus,
} from "./whatsappEmbeddedSignup.types";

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
  onStateChange?: (state: WhatsAppEmbeddedSignupState) => void;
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

function uniqueSteps(steps: WhatsAppConnectionStep[]) {
  return Array.from(new Set(steps));
}

function ensureStep(step: WhatsAppConnectionStep): WhatsAppConnectionStep {
  return step;
}

export function WhatsAppEmbeddedSignup({ onConnected, isConnecting, onConfigLoaded, onStateChange }: Props) {
  const [config, setConfig] = useState<{ app_id: string; config_id: string; graph_version: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [flowState, setFlowState] = useState<WhatsAppEmbeddedSignupState>(() => ({
    ...createInitialWhatsAppSignupState(),
    status: "loading_config",
  }));
  const sessionDataRef = useRef<{ waba_id?: string; phone_number_id?: string }>({});
  const pendingAuthRef = useRef<PendingAuthResponse | null>(null);
  const missingIdsTimeoutRef = useRef<number | null>(null);
  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const isEditorOrigin = currentOrigin.includes("lovableproject.com");

  useEffect(() => {
    onStateChange?.(flowState);
  }, [flowState, onStateChange]);

  const updateFlowState = (
    status: WhatsAppFlowStatus,
    currentStep: WhatsAppConnectionStep,
    patch?: Partial<WhatsAppEmbeddedSignupState>,
  ) => {
    setFlowState((prev) => ({
      ...prev,
      status,
      currentStep,
      updatedAt: Date.now(),
      ...patch,
    }));
  };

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
    updateFlowState("connecting", "connect", {
      completedSteps: uniqueSteps(["prepare", "login", "number"]),
      helperMessage: "Conta autenticada e número confirmado. Estamos conectando o canal à plataforma.",
      diagnosticMessage: null,
      hasCode: true,
      hasWabaId: true,
      hasPhoneNumberId: true,
    });
    console.info("[WhatsApp Embedded Signup] Dados completos recebidos", {
      origin: window.location.origin,
      hasCode: true,
      hasWabaId: true,
      hasPhoneNumberId: true,
    });
    onConnected({
      code: pending.code,
      waba_id,
      phone_number_id,
    });
    return true;
  };

  useEffect(() => {
    if (isConnecting) {
      updateFlowState("connecting", "connect", {
        completedSteps: uniqueSteps(["prepare", "login", "number"]),
        helperMessage: "Conectando o número à plataforma e preparando a sincronização inicial.",
        diagnosticMessage: null,
      });
    }
  }, [isConnecting]);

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
        updateFlowState("ready", "prepare", {
          helperMessage: "Quando clicar, a Meta abrirá o assistente oficial para escolher ou cadastrar o número do restaurante.",
          diagnosticMessage: null,
          completedSteps: [],
        });
        console.info("[WhatsApp Embedded Signup] Config carregada", {
          origin: window.location.origin,
          app_id: data.app_id,
          config_id: data.config_id,
          graph_version: data.graph_version || "v25.0",
        });
        await loadFacebookSdk(data.app_id, data.graph_version || "v25.0");
      } catch (e: any) {
        updateFlowState("error", "prepare", {
          helperMessage: null,
          diagnosticMessage: "Não foi possível carregar a configuração pública da Meta para este ambiente.",
        });
        toast.error("Não foi possível carregar o conector da Meta: " + (e?.message || ""));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [onConfigLoaded]);

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (!event.origin.endsWith("facebook.com")) return;

      try {
        const payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;

        const eventName = String(payload?.event || "UNKNOWN");
        const isFinishEvent = eventName === "FINISH" || eventName === "FINISH_GRANT_ONLY_API_ACCESS";
        const wabaId = payload?.data?.waba_id || payload?.data?.wabaId || payload?.sessionInfo?.waba_id || payload?.sessionInfo?.wabaId;
        const phoneNumberId =
          payload?.data?.phone_number_id ||
          payload?.data?.phoneNumberId ||
          payload?.data?.phone_number_id_list?.[0] ||
          payload?.data?.phone_number?.id ||
          payload?.sessionInfo?.phone_number_id ||
          payload?.sessionInfo?.phoneNumberId;

        console.info("[WhatsApp Embedded Signup] postMessage recebido", {
          origin: event.origin,
          event: eventName,
          hasWabaId: Boolean(wabaId),
          hasPhoneNumberId: Boolean(phoneNumberId),
          payload,
        });

        if (wabaId || phoneNumberId) {
          sessionDataRef.current = {
            waba_id: wabaId || sessionDataRef.current.waba_id,
            phone_number_id: phoneNumberId || sessionDataRef.current.phone_number_id,
          };
        }

        const hasWaba = Boolean(sessionDataRef.current.waba_id);
        const hasPhone = Boolean(sessionDataRef.current.phone_number_id);

        if (isFinishEvent) {
          updateFlowState(hasWaba && hasPhone ? "number_selected" : "awaiting_number", "number", {
            completedSteps: uniqueSteps([
              ensureStep("prepare"),
              ensureStep("login"),
              ...(hasWaba && hasPhone ? [ensureStep("number")] : []),
            ]),
            helperMessage: hasWaba && hasPhone
              ? eventName === "FINISH_GRANT_ONLY_API_ACCESS"
                ? "Coexistência concluída na Meta. Agora estamos finalizando o vínculo oficial do número com a plataforma."
                : "Número selecionado. Agora estamos finalizando a conexão com a plataforma."
              : "A autenticação foi concluída, mas a Meta ainda não devolveu os dados finais do número.",
            diagnosticMessage: hasWaba && hasPhone
              ? null
              : "Volte para a janela ou aba da Meta e finalize a etapa em que o número é escolhido, verificado e confirmado. Em coexistência, confirme também o vínculo do número que já está no WhatsApp Business.",
            lastMetaEvent: eventName,
            hasWabaId: hasWaba,
            hasPhoneNumberId: hasPhone,
            hasCode: Boolean(pendingAuthRef.current?.code),
          });
          flushConnectionIfReady();
          return;
        }

        if (eventName === "CANCEL") {
          sessionDataRef.current = {};
          pendingAuthRef.current = null;
          clearMissingIdsTimeout();
          updateFlowState("cancelled", "login", {
            completedSteps: [],
            helperMessage: "O assistente oficial foi interrompido antes da confirmação do número.",
            diagnosticMessage: "Reabra a conexão e conclua até a tela final em que o número do restaurante é confirmado.",
            lastMetaEvent: eventName,
            hasWabaId: false,
            hasPhoneNumberId: false,
            hasCode: false,
          });
          return;
        }

        updateFlowState(hasWaba || hasPhone ? "awaiting_number" : "login_authorized", "number", {
          completedSteps: uniqueSteps(["prepare", ...(pendingAuthRef.current?.code ? [ensureStep("login")] : [])]),
          helperMessage: hasWaba || hasPhone
            ? "A Meta já começou a preparar o número. Continue até a confirmação final no assistente oficial."
            : "Sua conta foi autenticada. Agora escolha ou cadastre o número do restaurante dentro do assistente oficial. Se for coexistência, siga até o vínculo final do número que já está no WhatsApp Business.",
          diagnosticMessage: null,
          lastMetaEvent: eventName,
          hasWabaId: hasWaba,
          hasPhoneNumberId: hasPhone,
          hasCode: Boolean(pendingAuthRef.current?.code),
        });
      } catch {
        // ignora mensagens que não pertençam ao fluxo oficial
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

    setOpening(true);
    pendingAuthRef.current = null;
    sessionDataRef.current = {};
    clearMissingIdsTimeout();
    updateFlowState("opening", "login", {
      completedSteps: ["prepare"],
      helperMessage: "Abrindo o assistente oficial da Meta. Faça login e continue até a etapa de escolha do número.",
      diagnosticMessage: null,
      hasCode: false,
      hasWabaId: false,
      hasPhoneNumberId: false,
      metaWindowMode: "popup",
      lastMetaEvent: null,
    });

    try {
      window.FB.login(
        (response: any) => {
          setOpening(false);
          console.info("[WhatsApp Embedded Signup] Resposta do FB.login", {
            origin: window.location.origin,
            status: response?.status,
            hasCode: Boolean(response?.authResponse?.code),
            response,
          });

          if (response?.authResponse?.code) {
            pendingAuthRef.current = {
              code: response.authResponse.code,
              receivedAt: Date.now(),
            };
            updateFlowState("login_authorized", "number", {
              completedSteps: uniqueSteps([ensureStep("prepare"), ensureStep("login")]),
              helperMessage: "Login confirmado. Agora escolha ou cadastre o número no assistente oficial da Meta e finalize a verificação.",
              diagnosticMessage: "Não feche a janela ou aba da Meta antes de concluir a seleção do número e a confirmação final.",
              hasCode: true,
              hasWabaId: false,
              hasPhoneNumberId: false,
            });

            if (flushConnectionIfReady()) return;

            clearMissingIdsTimeout();
            missingIdsTimeoutRef.current = window.setTimeout(() => {
              if (flushConnectionIfReady()) return;
              updateFlowState("awaiting_number", "number", {
                completedSteps: uniqueSteps(["prepare", "login"]),
                helperMessage: "Sua conta já foi autenticada, mas ainda falta concluir o número dentro do assistente oficial.",
                diagnosticMessage:
                  "Volte para a janela ou aba da Meta e termine todo o fluxo: escolher a empresa, selecionar ou cadastrar o número, validar o número e confirmar a conclusão.",
                hasCode: true,
                hasWabaId: Boolean(sessionDataRef.current.waba_id),
                hasPhoneNumberId: Boolean(sessionDataRef.current.phone_number_id),
              });
              toast.error("Faltou concluir a seleção e a confirmação do número na Meta.");
            }, META_COMPLETION_TIMEOUT_MS);
            return;
          }

          if (response?.status === "unknown") {
            updateFlowState("cancelled", "login", {
              completedSteps: ["prepare"],
              helperMessage: "O popup ou a nova aba foi fechado antes da conclusão do onboarding.",
              diagnosticMessage: "Abra novamente e conclua até a etapa final em que a Meta confirma o número do restaurante.",
            });
            toast.info("Conexão cancelada");
            return;
          }

          const originHint = isEditorOrigin
            ? `O teste atual está rodando dentro do editor em ${currentOrigin}; esse domínio também precisa estar liberado na Meta ou o fluxo deve ser testado pelo link publicado/preview compartilhável.`
            : `Garanta que o domínio ${currentOrigin} esteja liberado exatamente como aparece no navegador.`;
          updateFlowState("error", "login", {
            completedSteps: ["prepare"],
            helperMessage: null,
            diagnosticMessage: `A Meta recusou a abertura do fluxo para o app ${config.app_id}. ${originHint} Confira também se o config_id ${config.config_id} foi criado como WhatsApp Embedded Signup e no mesmo app do JSSDK.`,
          });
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
      updateFlowState("error", "login", {
        completedSteps: ["prepare"],
        helperMessage: null,
        diagnosticMessage: `${message} ${originHint}`,
      });
      toast.error("Falha ao abrir o popup da Meta.");
    }
  };

  const showNeutralHint = !flowState.diagnosticMessage && !loading;
  const statusTone = flowState.status === "error" || flowState.status === "cancelled" ? "destructive" : flowState.status === "connecting" ? "primary" : "muted";

  return (
    <div className="space-y-3">
      <Button onClick={handleClick} disabled={loading || opening || isConnecting || !config} size="lg" className="w-full">
        {loading ? (
          <>
            <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Carregando…
          </>
        ) : opening || isConnecting ? (
          <>
            <Loader2 className="mr-2 h-5 w-5 animate-spin" />
            {isConnecting ? "Conectando número…" : "Abrindo Meta…"}
          </>
        ) : (
          <>
            <svg className="mr-2 h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
            </svg>
            Continuar com Facebook
          </>
        )}
      </Button>

      {flowState.helperMessage && (
        <div className="rounded-md border border-border/60 bg-muted/30 p-3 text-left text-xs text-muted-foreground">
          {flowState.helperMessage}
        </div>
      )}

      {flowState.diagnosticMessage && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-left text-xs text-destructive">
          {flowState.diagnosticMessage}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-md border border-border/60 bg-background p-3 text-xs">
          <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
            {flowState.hasCode ? <CircleCheckBig className="h-4 w-4 text-success" /> : <AlertTriangle className="h-4 w-4 text-warning" />}
            Login com Meta
          </div>
          <p className="text-muted-foreground">
            {flowState.hasCode ? "Autenticado. Falta concluir a etapa do número." : "O restaurante precisa autenticar com a conta que administra o WhatsApp Business."}
          </p>
        </div>

        <div className="rounded-md border border-border/60 bg-background p-3 text-xs">
          <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
            {flowState.hasPhoneNumberId ? <CircleCheckBig className="h-4 w-4 text-success" /> : <AlertTriangle className="h-4 w-4 text-warning" />}
            Número do restaurante
          </div>
          <p className="text-muted-foreground">
            {flowState.hasPhoneNumberId
              ? "Número identificado pela Meta e pronto para ser vinculado à plataforma."
              : "Selecione ou cadastre o número do próprio restaurante e conclua a verificação até a tela final."}
          </p>
        </div>

        <div className="rounded-md border border-border/60 bg-background p-3 text-xs">
          <div className="mb-1 flex items-center gap-2 font-medium text-foreground">
            <ExternalLink className={`h-4 w-4 ${statusTone === "destructive" ? "text-destructive" : statusTone === "primary" ? "text-primary" : "text-muted-foreground"}`} />
            Janela oficial da Meta
          </div>
          <p className="text-muted-foreground">
            A Meta pode abrir popup ou nova aba. Isso é normal no fluxo oficial; só feche depois da confirmação do número.
          </p>
        </div>
      </div>

      {showNeutralHint && (
        <div className="rounded-md border border-border/60 bg-muted/20 p-3 text-left text-xs text-muted-foreground">
          O fluxo recomendado é sempre o oficial da Meta: autenticar, escolher a empresa, selecionar ou cadastrar o número e confirmar a conclusão.
        </div>
      )}

      {isEditorOrigin && !flowState.diagnosticMessage && (
        <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-left text-xs text-foreground">
          Este teste está rodando dentro do editor em <span className="font-mono break-all">{currentOrigin}</span>. Se esse domínio não estiver liberado na Meta, o popup pode falhar mesmo com o app e o config_id corretos.
        </div>
      )}
    </div>
  );
}
