import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "./useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { getWhatsAppFunctionErrorMessage, invokeWhatsAppSend } from "@/lib/whatsapp-send";
import { buildWhatsAppQrDataUrl } from "@/lib/whatsapp-qr";

type CustomerMessageRow = {
  id: string;
  customer_phone: string;
  customer_name: string | null;
  direction: string;
  message_text: string;
  message_type: string;
  source_id: string | null;
  status: string;
  created_at: string;
};

type WhatsAppLogRow = {
  id: string;
  to_phone: string;
  status: string;
  provider_status: string | null;
  direction: string;
  message_type: string;
  template_name: string | null;
  error_code: string | null;
  error_message: string | null;
  provider_message_id: string | null;
  payload: any;
  raw_response: any;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  created_at: string;
};

type WhatsAppWebhookEventRow = {
  id: string;
  provider: string;
  event_type: string;
  direction: string | null;
  event_status: string | null;
  customer_phone: string | null;
  payload: any;
  payload_summary: string | null;
  source_instance_id: string | null;
  created_at: string;
};

type EmbeddedSignupPayload = {
  code: string;
  waba_id: string;
  phone_number_id: string;
};

function getPollingInterval(state: any) {
  if (state?.provider === "meta_cloud") {
    if (state?.connection_status === "connected") return 30000;
    if (state?.connection_status === "pending_number_selection") return 10000;
    return 20000;
  }

  if (state?.connection_status === "not_configured") return 30000;
  if (state?.connected) return 15000;
  if (state?.connection_status === "pending_qr" || state?.connection_status === "awaiting_sync") return 5000;
  return 10000;
}

export function useWhatsAppIntegration() {
  const { restaurant } = useRestaurant();
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const restaurantId = restaurant?.id;

  const integration = useQuery({
    queryKey: ["whatsapp-integration", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_integrations")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const channelConfig = useQuery({
    queryKey: ["whatsapp-config", restaurantId],
    enabled: !!user && !loading,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-config", {
        body: restaurantId ? { restaurant_id: restaurantId } : {},
      });
      if (error) throw error;
      return data as any;
    },
  });

  const connectionStatus = useQuery({
    queryKey: ["whatsapp-connection-status", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    refetchInterval: (query) => getPollingInterval(query.state.data),
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-connection-status", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      return data;
    },
  });

  const templates = useQuery({
    queryKey: ["whatsapp-templates", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_templates")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .order("name");
      if (error) throw error;
      return data || [];
    },
  });

  const statusConfig = useQuery({
    queryKey: ["whatsapp-status-config", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_status_config")
        .select("*")
        .eq("restaurant_id", restaurantId!);
      if (error) throw error;
      return data || [];
    },
  });

  const conversations = useQuery({
    queryKey: ["whatsapp-conversations", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_messages")
        .select("id, customer_phone, customer_name, direction, message_text, message_type, source_id, status, created_at")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data || []) as CustomerMessageRow[];
    },
  });

  const messageLogs = useQuery({
    queryKey: ["whatsapp-message-logs", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_messages_log")
        .select("id, to_phone, status, provider_status, direction, message_type, template_name, error_code, error_message, provider_message_id, payload, raw_response, sent_at, delivered_at, read_at, failed_at, created_at")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data || []) as WhatsAppLogRow[];
    },
  });

  const webhookEvents = useQuery({
    queryKey: ["whatsapp-webhook-events", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_webhook_events")
        .select("id, provider, event_type, direction, event_status, customer_phone, payload, payload_summary, source_instance_id, created_at")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data || []) as WhatsAppWebhookEventRow[];
    },
  });

  const diagnostics = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-instance-diagnostics", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getWhatsAppFunctionErrorMessage(data, "Não foi possível consultar o diagnóstico da instância."));
      }
      return data as any;
    },
    onError: (error: any) => toast.error("Erro ao validar instância: " + (error?.message || "")),
  });

  const sendTestMessage = useMutation({
    mutationFn: async (vars: { to_phone: string; message: string; customer_name?: string | null }) => {
      return await invokeWhatsAppSend({
        restaurant_id: restaurantId!,
        to_phone: vars.to_phone,
        customer_name: vars.customer_name ?? null,
        message: vars.message,
        message_type: "manual",
        source_id: null,
      });
    },
    onSuccess: async () => {
      toast.success("Mensagem de teste enviada.");
      await qc.invalidateQueries({ queryKey: ["whatsapp-conversations", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-message-logs", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-webhook-events", restaurantId] });
    },
    onError: (error: any) => toast.error("Erro ao testar envio: " + (error?.message || "")),
  });

  const generateQr = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-direct-connect", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getWhatsAppFunctionErrorMessage(data, "Não foi possível gerar o QR da Z-API."));
      }
      return data;
    },
    onSuccess: async (data: any) => {
      toast.success(data?.connection_status === "connected" ? "WhatsApp conectado." : "QR atualizado para leitura.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["whatsapp-integration", restaurantId] }),
        qc.invalidateQueries({ queryKey: ["whatsapp-connection-status", restaurantId] }),
        qc.invalidateQueries({ queryKey: ["whatsapp-message-logs", restaurantId] }),
      ]);
    },
    onError: (error: any) => toast.error("Erro ao gerar QR: " + (error?.message || "")),
  });

  const connectOfficial = useMutation({
    mutationFn: async (payload: EmbeddedSignupPayload) => {
      const { data, error } = await supabase.functions.invoke("whatsapp-exchange-code", {
        body: {
          restaurant_id: restaurantId,
          ...payload,
        },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getWhatsAppFunctionErrorMessage(data, "Não foi possível concluir a conexão oficial da Meta."));
      }
      return data;
    },
    onSuccess: async () => {
      toast.success("Canal oficial conectado com sucesso.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["whatsapp-integration", restaurantId] }),
        qc.invalidateQueries({ queryKey: ["whatsapp-connection-status", restaurantId] }),
        qc.invalidateQueries({ queryKey: ["whatsapp-templates", restaurantId] }),
      ]);
    },
    onError: (error: any) => toast.error("Erro ao concluir a conexão oficial: " + (error?.message || "")),
  });

  const disconnect = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-disconnect", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getWhatsAppFunctionErrorMessage(data, "Não foi possível desconectar o WhatsApp."));
      }
      return data;
    },
    onSuccess: async () => {
      toast.success("WhatsApp desconectado");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["whatsapp-integration", restaurantId] }),
        qc.invalidateQueries({ queryKey: ["whatsapp-templates", restaurantId] }),
        qc.invalidateQueries({ queryKey: ["whatsapp-connection-status", restaurantId] }),
      ]);
      await connectionStatus.refetch();
    },
    onError: (error: any) => toast.error("Erro ao desconectar: " + (error?.message || "")),
  });

  const upsertStatusConfig = useMutation({
    mutationFn: async (vars: { order_status: string; template_id: string | null; is_enabled: boolean; variable_mapping?: any }) => {
      const { data: existing, error: existingError } = await supabase
        .from("whatsapp_status_config")
        .select("id")
        .eq("restaurant_id", restaurantId!)
        .eq("order_status", vars.order_status as any)
        .maybeSingle();
      if (existingError) throw existingError;

      if (existing) {
        const { error } = await supabase
          .from("whatsapp_status_config")
          .update({
            template_id: vars.template_id,
            is_enabled: vars.is_enabled,
            variable_mapping: vars.variable_mapping ?? {},
          })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("whatsapp_status_config")
          .insert({
            restaurant_id: restaurantId!,
            order_status: vars.order_status as any,
            template_id: vars.template_id,
            is_enabled: vars.is_enabled,
            variable_mapping: vars.variable_mapping ?? {},
          });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["whatsapp-status-config", restaurantId] }),
  });

  const resolvedIntegration = connectionStatus.data?.integration ?? integration.data ?? null;
  const inferredProvider = connectionStatus.data?.provider
    ?? resolvedIntegration?.provider
    ?? (resolvedIntegration?.provider_instance_id ? "zapi" : resolvedIntegration?.phone_number_id ? "meta_cloud" : "unset");
  const integrationConfigured = !!(
    resolvedIntegration?.provider_instance_id &&
    resolvedIntegration?.provider_client_token &&
    resolvedIntegration?.provider_token
  );
  const rawConnectionState = connectionStatus.data?.connection_status
    ?? resolvedIntegration?.connection_status
    ?? resolvedIntegration?.status
    ?? "not_configured";
  const normalizedConnected = !!connectionStatus.data?.connected || rawConnectionState === "connected";
  const qrCodeSrc =
    connectionStatus.data?.qr_code_data_url
    || buildWhatsAppQrDataUrl(connectionStatus.data?.qr_code_base64_raw)
    || buildWhatsAppQrDataUrl(connectionStatus.data?.qr_code_base64)
    || buildWhatsAppQrDataUrl(resolvedIntegration?.qr_code_base64)
    || null;
  const webhookReady = !!resolvedIntegration?.webhook_url;
  const hasInboundEvents = (webhookEvents.data || []).some((event) => event.direction === "inbound") || (conversations.data || []).some((item) => item.direction === "inbound");
  const latestWebhookEvent = (webhookEvents.data || [])[0] ?? null;
  const isWaitingQr = rawConnectionState === "pending_qr" || rawConnectionState === "awaiting_sync";
  const connectionError = connectionStatus.data?.last_error ?? resolvedIntegration?.last_error ?? null;
  const hasQrCode = !!qrCodeSrc;
  const canGenerateQr = inferredProvider !== "meta_cloud" && integrationConfigured && !generateQr.isPending && !disconnect.isPending && !normalizedConnected;
  const validatedConnectedPhone = normalizedConnected
    ? connectionStatus.data?.display_phone_number
      || connectionStatus.data?.connected_phone
      || resolvedIntegration?.display_phone_number
      || resolvedIntegration?.connected_phone
      || null
    : null;
  const zapiSetupState = !integrationConfigured
    ? "not_provisioned"
    : normalizedConnected
      ? "connected"
      : isWaitingQr
        ? rawConnectionState
        : rawConnectionState === "error"
          ? "error"
          : "ready_for_qr";

  return {
    integration: resolvedIntegration,
    integrationLoading: integration.isLoading,
    integrationConfigured,
    templates: templates.data || [],
    templatesLoading: templates.isLoading,
    statusConfig: statusConfig.data || [],
    conversations: conversations.data || [],
    conversationsLoading: conversations.isLoading,
    messageLogs: messageLogs.data || [],
    messageLogsLoading: messageLogs.isLoading,
    webhookEvents: webhookEvents.data || [],
    webhookEventsLoading: webhookEvents.isLoading,
    latestWebhookEvent,
    connectionStatus: connectionStatus.data ?? null,
    connectionState: rawConnectionState,
    connectionStatusLoading: connectionStatus.isLoading,
    connectionStatusRefreshing: connectionStatus.isFetching,
    channelConfig: channelConfig.data ?? null,
    channelConfigLoading: channelConfig.isLoading,
    providerMode: inferredProvider,
    isMetaProvider: inferredProvider === "meta_cloud",
    isZapiProvider: inferredProvider === "zapi" || inferredProvider === "unset",
    zapiSetupState,
    generateQr,
    connectOfficial,
    disconnect,
    diagnostics,
    sendTestMessage,
    upsertStatusConfig,
    refreshConnectionStatus: connectionStatus.refetch,
    infoMessage: connectionStatus.data?.info_message ?? null,
    canSendMessages: normalizedConnected,
    canUseAutomation: normalizedConnected,
    isConnected: normalizedConnected,
    validatedConnectedPhone,
    isWaitingQr,
    hasQrCode,
    canGenerateQr,
    qrCodeSrc,
    connectionError,
    webhookReady,
    hasInboundEvents,
  };
}
