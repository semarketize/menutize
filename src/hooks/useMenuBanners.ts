import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export interface MenuBanner {
  id: string;
  restaurant_id: string;
  image_url: string;
  link_url: string | null;
  product_id: string | null;
  title: string | null;
  order_index: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

const TABLE = "menu_banners" as const;

/** Public read of active banners ordered for the carousel. */
export function useActiveMenuBanners(restaurantId: string | undefined) {
  return useQuery<MenuBanner[]>({
    queryKey: ["menu-banners", "active", restaurantId],
    queryFn: async () => {
      if (!restaurantId) return [];
      const { data, error } = await supabase
        .from(TABLE as any)
        .select("*")
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as MenuBanner[];
    },
    enabled: !!restaurantId,
    staleTime: 5 * 60 * 1000,
  });
}

/** Admin: list all banners (active + inactive) of a restaurant. */
export function useMenuBanners(restaurantId: string | undefined) {
  const qc = useQueryClient();
  const { toast } = useToast();

  const list = useQuery<MenuBanner[]>({
    queryKey: ["menu-banners", "admin", restaurantId],
    queryFn: async () => {
      if (!restaurantId) return [];
      const { data, error } = await supabase
        .from(TABLE as any)
        .select("*")
        .eq("restaurant_id", restaurantId)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data || []) as unknown as MenuBanner[];
    },
    enabled: !!restaurantId,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["menu-banners"] });
  };

  const create = useMutation({
    mutationFn: async (input: {
      image_url: string;
      link_url?: string | null;
      product_id?: string | null;
      title?: string | null;
      is_active?: boolean;
    }) => {
      if (!restaurantId) throw new Error("Restaurante não identificado");
      const nextIndex =
        (list.data?.reduce((max, b) => Math.max(max, b.order_index), -1) ?? -1) + 1;
      const { data, error } = await supabase
        .from(TABLE as any)
        .insert({
          restaurant_id: restaurantId,
          image_url: input.image_url,
          link_url: input.link_url || null,
          product_id: input.product_id || null,
          title: input.title || null,
          order_index: nextIndex,
          is_active: input.is_active ?? true,
        } as any)
        .select()
        .single();
      if (error) throw error;
      return data as unknown as MenuBanner;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Banner criado" });
    },
    onError: (err: any) => {
      toast({
        title: "Erro ao criar banner",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    },
  });

  const update = useMutation({
    mutationFn: async (input: { id: string; patch: Partial<MenuBanner> }) => {
      const { error } = await supabase
        .from(TABLE as any)
        .update(input.patch as any)
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Banner atualizado" });
    },
    onError: (err: any) => {
      toast({
        title: "Erro ao atualizar",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from(TABLE as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast({ title: "Banner excluído" });
    },
    onError: (err: any) => {
      toast({
        title: "Erro ao excluir",
        description: err?.message || "Tente novamente.",
        variant: "destructive",
      });
    },
  });

  const reorder = useMutation({
    mutationFn: async (orderedIds: string[]) => {
      // Update each banner's order_index sequentially based on the new order
      await Promise.all(
        orderedIds.map((id, idx) =>
          supabase
            .from(TABLE as any)
            .update({ order_index: idx } as any)
            .eq("id", id),
        ),
      );
    },
    onSuccess: () => invalidate(),
  });

  const activeCount = (list.data || []).filter((b) => b.is_active).length;

  return { list, create, update, remove, reorder, activeCount };
}
