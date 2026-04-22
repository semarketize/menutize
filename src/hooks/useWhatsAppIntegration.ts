import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "./useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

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
    connectionStatus: connectionStatus.data ?? null,
    connectionStatusLoading: connectionStatus.isLoading,
    connectionStatusRefreshing: connectionStatus.isFetching,
    generateQr,
    disconnect,
    upsertStatusConfig,
    refreshConnectionStatus: connectionStatus.refetch,
    infoMessage: connectionStatus.data?.info_message ?? null,
    canSendMessages: normalizedConnected,
    canUseAutomation: normalizedConnected,
    isConnected: normalizedConnected,
  };
}
