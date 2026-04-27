import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export type TemplateCategory =
  | "coupon"
  | "reactivation"
  | "seasonal"
  | "post_order"
  | "welcome"
  | "loyalty"
  | "review"
  | "order_status"
  | "payment"
  | "cart_recovery";

export interface WhatsAppTemplate {
  id: string;
  restaurant_id: string | null;
  category: TemplateCategory;
  subcategory: string | null;
  title: string;
  description: string | null;
  body: string;
  suggested_variables: string[];
  icon: string;
  is_favorite: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export const TEMPLATE_CATEGORIES: { value: TemplateCategory; label: string; emoji: string }[] = [
  { value: "coupon", label: "Cupom & Desconto", emoji: "🎟️" },
  { value: "reactivation", label: "Reativação", emoji: "💚" },
  { value: "seasonal", label: "Datas comemorativas", emoji: "🎉" },
  { value: "post_order", label: "Pós-pedido", emoji: "✅" },
  { value: "order_status", label: "Status do pedido", emoji: "📦" },
  { value: "payment", label: "Pagamento", emoji: "💳" },
  { value: "cart_recovery", label: "Carrinho abandonado", emoji: "🛒" },
  { value: "welcome", label: "Boas-vindas", emoji: "👋" },
  { value: "loyalty", label: "Fidelidade", emoji: "💎" },
  { value: "review", label: "Avaliação", emoji: "⭐" },
];

export const TEMPLATE_ICONS = [
  "Ticket","Gift","Cake","Heart","Crown","Sparkles","Zap","Star",
  "MessageSquare","ChefHat","Truck","Trophy","PartyPopper","Award","Flame","Flower",
] as const;

export function useWhatsAppTemplates(restaurantId: string | undefined) {
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ["wa-templates", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_message_templates")
        .select("*")
        .or(`restaurant_id.is.null,restaurant_id.eq.${restaurantId}`)
        .eq("is_active", true)
        .order("category", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as WhatsAppTemplate[];
    },
    staleTime: 60_000,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["wa-templates", restaurantId] });

  const createMutation = useMutation({
    mutationFn: async (input: Omit<WhatsAppTemplate, "id" | "created_at" | "updated_at" | "is_favorite" | "is_active" | "restaurant_id">) => {
      if (!restaurantId) throw new Error("Restaurante não encontrado");
      const { error } = await supabase.from("whatsapp_message_templates").insert({
        ...input,
        restaurant_id: restaurantId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Template criado");
      invalidate();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao criar template"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<WhatsAppTemplate> & { id: string }) => {
      const { error } = await supabase
        .from("whatsapp_message_templates")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Template atualizado");
      invalidate();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao atualizar"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("whatsapp_message_templates").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Template removido");
      invalidate();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao remover"),
  });

  const duplicateMutation = useMutation({
    mutationFn: async (template: WhatsAppTemplate) => {
      if (!restaurantId) throw new Error("Restaurante não encontrado");
      const { data, error } = await supabase
        .from("whatsapp_message_templates")
        .insert({
          restaurant_id: restaurantId,
          category: template.category,
          subcategory: template.subcategory,
          title: `${template.title} (cópia)`,
          description: template.description,
          body: template.body,
          suggested_variables: template.suggested_variables,
          icon: template.icon,
        })
        .select()
        .single();
      if (error) throw error;
      return data as WhatsAppTemplate;
    },
    onSuccess: () => {
      toast.success("Template duplicado para 'Meus templates'");
      invalidate();
    },
    onError: (e: any) => toast.error(e.message || "Erro ao duplicar"),
  });

  const toggleFavorite = useMutation({
    mutationFn: async (template: WhatsAppTemplate) => {
      // Só pode favoritar templates próprios. Sistema -> duplicar primeiro.
      if (!template.restaurant_id) throw new Error("Duplique este template do sistema para favoritá-lo.");
      const { error } = await supabase
        .from("whatsapp_message_templates")
        .update({ is_favorite: !template.is_favorite })
        .eq("id", template.id);
      if (error) throw error;
    },
    onSuccess: () => invalidate(),
    onError: (e: any) => toast.error(e.message || "Erro ao favoritar"),
  });

  return {
    templates: query.data || [],
    isLoading: query.isLoading,
    create: createMutation.mutateAsync,
    update: updateMutation.mutateAsync,
    remove: deleteMutation.mutateAsync,
    duplicate: duplicateMutation.mutateAsync,
    toggleFavorite: toggleFavorite.mutate,
  };
}