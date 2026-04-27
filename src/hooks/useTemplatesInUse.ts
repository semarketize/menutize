import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Representa um lugar onde um template (texto de mensagem) está em uso atualmente.
 * Agrega "Automações" e "Campanhas" do restaurante.
 */
export interface TemplateUsage {
  id: string;
  source: "automation" | "campaign";
  name: string;
  body: string;
  is_active: boolean;
  trigger_type?: string | null;
  status?: string | null;
  updated_at: string;
}

/**
 * Normaliza texto pra comparar templates (remove espaços extras e quebras de linha repetidas).
 */
function normalize(text: string): string {
  return (text || "").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Compara se duas mensagens correspondem (igualdade após normalização).
 */
export function templatesMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  return normalize(a) === normalize(b);
}

export function useTemplatesInUse(restaurantId: string | undefined) {
  return useQuery({
    queryKey: ["templates-in-use", restaurantId],
    enabled: !!restaurantId,
    staleTime: 30_000,
    queryFn: async (): Promise<TemplateUsage[]> => {
      const [autos, camps] = await Promise.all([
        supabase
          .from("campaign_automations")
          .select("id, name, message_template, is_active, trigger_type, updated_at")
          .eq("restaurant_id", restaurantId!),
        supabase
          .from("customer_campaigns")
          .select("id, name, message_template, status, updated_at")
          .eq("restaurant_id", restaurantId!),
      ]);

      if (autos.error) throw autos.error;
      if (camps.error) throw camps.error;

      const list: TemplateUsage[] = [];

      for (const a of autos.data || []) {
        if (!a.message_template) continue;
        list.push({
          id: a.id,
          source: "automation",
          name: a.name,
          body: a.message_template,
          is_active: !!a.is_active,
          trigger_type: a.trigger_type,
          updated_at: a.updated_at,
        });
      }

      for (const c of camps.data || []) {
        if (!c.message_template) continue;
        list.push({
          id: c.id,
          source: "campaign",
          name: c.name,
          body: c.message_template,
          is_active: c.status === "active" || c.status === "scheduled" || c.status === "sent",
          status: c.status,
          updated_at: c.updated_at,
        });
      }

      return list;
    },
  });
}