import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "./useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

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

function getFunctionErrorMessage(data: any, fallback: string) {
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (typeof data?.details === "string" && data.details.trim()) return data.details;
  if (typeof data?.error_description === "string" && data.error_description.trim()) return data.error_description;
  if (typeof data?.error === "string" && data.error.trim()) return data.error;
  return fallback;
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

  const connectionStatus = useQuery({
    queryKey: ["whatsapp-connection-status", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    refetchInterval: (query) => {
      const state = query.state.data as any;
      if (state?.connection_status === "not_configured") return 30000;
      return state?.connected ? 15000 : 5000;
    },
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

  const diagnostics = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-instance-diagnostics", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getFunctionErrorMessage(data, "Não foi possível consultar o diagnóstico da instância."));
      }
      return data as any;
    },
    onError: (error: any) => toast.error("Erro ao validar instância: " + (error?.message || "")),
  });

  const sendTestMessage = useMutation({
    mutationFn: async (vars: { to_phone: string; message: string; customer_name?: string | null }) => {
      const { data, error } = await supabase.functions.invoke("whatsapp-send", {
        body: {
          restaurant_id: restaurantId,
          to_phone: vars.to_phone,
          customer_name: vars.customer_name ?? null,
          message: vars.message,
          message_type: "manual",
          source_id: null,
        },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getFunctionErrorMessage(data, "Não foi possível enviar a mensagem de teste."));
      }
      return data as any;
    },
    onSuccess: async () => {
      toast.success("Mensagem de teste enviada.");
      await qc.invalidateQueries({ queryKey: ["whatsapp-conversations", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-message-logs", restaurantId] });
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
        throw new Error(getFunctionErrorMessage(data, "Não foi possível gerar o QR da Z-API."));
      }
      return data;
    },
    onSuccess: async (data: any) => {
      toast.success(data?.connection_status === "connected" ? "WhatsApp conectado." : "QR atualizado para leitura.");
      await qc.invalidateQueries({ queryKey: ["whatsapp-integration", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-connection-status", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-message-logs", restaurantId] });
    },
    onError: (error: any) => toast.error("Erro ao gerar QR: " + (error?.message || "")),
  });

  const disconnect = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-disconnect", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) {
        throw new Error(getFunctionErrorMessage(data, "Não foi possível desconectar o WhatsApp."));
      }
      return data;
    },
    onSuccess: async () => {
      toast.success("WhatsApp desconectado");
      await qc.invalidateQueries({ queryKey: ["whatsapp-integration", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-templates", restaurantId] });
      await qc.invalidateQueries({ queryKey: ["whatsapp-connection-status", restaurantId] });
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
  const normalizedConnected = !!connectionStatus.data?.connected || connectionStatus.data?.connection_status === "connected";
  const integrationConfigured = !!(
    resolvedIntegration?.provider_instance_id &&
    resolvedIntegration?.provider_client_token &&
    resolvedIntegration?.provider_token
  );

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
    connectionStatus: connectionStatus.data ?? null,
    connectionStatusLoading: connectionStatus.isLoading,
    connectionStatusRefreshing: connectionStatus.isFetching,
    generateQr,
    disconnect,
    diagnostics,
    sendTestMessage,
    upsertStatusConfig,
    refreshConnectionStatus: connectionStatus.refetch,
    infoMessage: connectionStatus.data?.info_message ?? null,
    canSendMessages: normalizedConnected,
    canUseAutomation: normalizedConnected,
    isConnected: normalizedConnected,
  };
}
