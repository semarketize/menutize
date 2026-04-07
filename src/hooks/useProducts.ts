import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Tables } from "@/integrations/supabase/types";
import { useToast } from "@/hooks/use-toast";

export type Product = Tables<"products">;

export interface OptionChoice {
  name: string;
  price: number;
  image_url?: string | null;
  description?: string;
}

export interface OptionGroup {
  name: string;
  type: "single" | "multiple" | "add_ons";
  required: boolean;
  min?: number;
  max?: number;
  options: OptionChoice[];
}

export interface ComboGroup {
  name: string;
  min: number;
  max: number;
  product_ids: string[];
}

export function useProducts(categoryFilter?: string | null) {
  const { restaurant } = useRestaurant();
  const { toast } = useToast();
  const qc = useQueryClient();
  const restaurantId = restaurant?.id;

  const query = useQuery({
    queryKey: ["products", restaurantId, categoryFilter],
    queryFn: async () => {
      let q = supabase
        .from("products")
        .select("*, categories(name)")
        .eq("restaurant_id", restaurantId!)
        .order("name");
      if (categoryFilter) {
        q = q.eq("category_id", categoryFilter);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
    enabled: !!restaurantId,
  });

  const upsert = useMutation({
    mutationFn: async (values: Partial<Product> & { name: string; price: number }) => {
      if (values.id) {
        const { error } = await supabase.from("products").update(values).eq("id", values.id).select();
        if (error) throw error;
      } else {
        const { error } = await supabase.from("products").insert({ ...values, restaurant_id: restaurantId! }).select();
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast({ title: "Produto salvo!" });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("products").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast({ title: "Produto excluído!" });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("products").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });

  const togglePaused = useMutation({
    mutationFn: async ({ id, is_paused }: { id: string; is_paused: boolean }) => {
      const { error } = await supabase.from("products").update({ is_paused } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["products"] });
      toast({ title: "Produto atualizado!" });
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  return {
    products: query.data || [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
    upsertProduct: upsert.mutateAsync,
    deleteProduct: remove.mutateAsync,
    toggleProductActive: toggleActive.mutateAsync,
    toggleProductPaused: togglePaused.mutateAsync,
    isSaving: upsert.isPending,
  };
}
