import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Tables } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";

export type Category = Tables<"categories">;

export function useCategories() {
  const { restaurant } = useRestaurant();
  const { toast } = useToast();
  const qc = useQueryClient();
  const restaurantId = restaurant?.id;

  const query = useQuery({
    queryKey: ["categories", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .order("order_index", { ascending: true });
      if (error) throw error;
      return data as Category[];
    },
    enabled: !!restaurantId,
  });

  const upsert = useMutation({
    mutationFn: async (values: Partial<Category> & { name: string }) => {
      if (values.id) {
        const { error } = await supabase.from("categories").update(values).eq("id", values.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("categories").insert({ ...values, restaurant_id: restaurantId! });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["categories"] });
      toast({ title: "Categoria salva!" });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["categories"] });
      toast({ title: "Categoria excluída!" });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const reorder = useMutation({
    mutationFn: async (items: { id: string; order_index: number }[]) => {
      for (const item of items) {
        await supabase.from("categories").update({ order_index: item.order_index }).eq("id", item.id);
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categories"] }),
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("categories").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["categories"] }),
  });

  return {
    categories: query.data || [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    upsertCategory: upsert.mutateAsync,
    deleteCategory: remove.mutateAsync,
    reorderCategories: reorder.mutateAsync,
    toggleCategoryActive: toggleActive.mutateAsync,
    isSaving: upsert.isPending,
  };
}
