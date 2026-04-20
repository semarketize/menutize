import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "./useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export function useWhatsAppIntegration() {
  const { restaurant } = useRestaurant();
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const restaurantId = restaurant?.id;

  const integration = useQuery({
    queryKey: ["whatsapp-integration", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data } = await supabase
        .from("whatsapp_integrations")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .maybeSingle();
      return data;
    },
  });

  const templates = useQuery({
    queryKey: ["whatsapp-templates", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data } = await supabase
        .from("whatsapp_templates")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .order("name");
      return data || [];
    },
  });

  const statusConfig = useQuery({
    queryKey: ["whatsapp-status-config", restaurantId],
    enabled: !!user && !loading && !!restaurantId,
    queryFn: async () => {
      const { data } = await supabase
        .from("whatsapp_status_config")
        .select("*")
        .eq("restaurant_id", restaurantId!);
      return data || [];
    },
  });

  const exchangeCode = useMutation({
    mutationFn: async (vars: { code: string; waba_id: string; phone_number_id: string }) => {
      const { data, error } = await supabase.functions.invoke("whatsapp-exchange-code", {
        body: { restaurant_id: restaurantId, ...vars },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      return data;
    },
    onSuccess: () => {
      toast.success("WhatsApp conectado!");
      qc.invalidateQueries({ queryKey: ["whatsapp-integration"] });
    },
    onError: (e: any) => toast.error("Falha ao conectar: " + (e?.message || "tente novamente")),
  });

  const directConnect = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-direct-connect", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any)?.details || (data as any).error);
      return data;
    },
    onSuccess: (d: any) => {
      toast.success(`Conectado! Número ${d?.display_phone_number || ""}`);
      qc.invalidateQueries({ queryKey: ["whatsapp-integration"] });
    },
    onError: (e: any) => toast.error("Falha: " + (e?.message || "tente novamente")),
  });

  const disconnect = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-disconnect", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("WhatsApp desconectado");
      qc.invalidateQueries({ queryKey: ["whatsapp-integration"] });
    },
  });

  const syncTemplates = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("whatsapp-sync-templates", {
        body: { restaurant_id: restaurantId },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      return data;
    },
    onSuccess: (d: any) => {
      toast.success(`${d?.synced ?? 0} templates sincronizados`);
      qc.invalidateQueries({ queryKey: ["whatsapp-templates"] });
    },
    onError: (e: any) => toast.error("Erro ao sincronizar: " + (e?.message || "")),
  });

  const upsertStatusConfig = useMutation({
    mutationFn: async (vars: { order_status: string; template_id: string | null; is_enabled: boolean; variable_mapping?: any }) => {
      // Tenta update primeiro
      const { data: existing } = await supabase
        .from("whatsapp_status_config")
        .select("id")
        .eq("restaurant_id", restaurantId!)
        .eq("order_status", vars.order_status as any)
        .maybeSingle();
      if (existing) {
        const { error } = await supabase
          .from("whatsapp_status_config")
          .update({ template_id: vars.template_id, is_enabled: vars.is_enabled, variable_mapping: vars.variable_mapping ?? {} })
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["whatsapp-status-config"] }),
  });

  return {
    integration: integration.data,
    integrationLoading: integration.isLoading,
    templates: templates.data || [],
    templatesLoading: templates.isLoading,
    statusConfig: statusConfig.data || [],
    exchangeCode,
    disconnect,
    syncTemplates,
    upsertStatusConfig,
    directConnect,
    isConnected: !!integration.data && integration.data.status === "connected",
  };
}
