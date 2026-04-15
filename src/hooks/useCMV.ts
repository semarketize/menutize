import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

// ── Types ──────────────────────────────────────────────

export interface Ingredient {
  id: string;
  restaurant_id: string;
  name: string;
  unit: string;
  cost_per_unit: number;
  current_stock: number;
  min_stock: number;
  supplier: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductRecipe {
  id: string;
  product_id: string;
  ingredient_id: string;
  quantity: number;
  unit: string;
  created_at: string;
  ingredient?: Ingredient;
}

export interface StockPurchase {
  id: string;
  restaurant_id: string;
  ingredient_id: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  supplier: string | null;
  purchase_date: string;
  invoice_number: string | null;
  created_at: string;
  ingredient?: Ingredient;
}

export interface IngredientFormData {
  name: string;
  unit: string;
  cost_per_unit: number;
  current_stock: number;
  min_stock: number;
  supplier: string;
}

export interface PurchaseFormData {
  ingredient_id: string;
  quantity: number;
  unit_cost: number;
  supplier: string;
  purchase_date: string;
  invoice_number: string;
}

export interface RecipeLineData {
  ingredient_id: string;
  quantity: number;
  unit: string;
}

export const UNITS = ["kg", "g", "L", "ml", "un"] as const;

// ── Hook ───────────────────────────────────────────────

export function useCMV() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const rid = restaurant?.id;

  // ── Ingredients ──────────────────────────────────────
  const ingredientsQuery = useQuery({
    queryKey: ["ingredients", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ingredients")
        .select("*")
        .eq("restaurant_id", rid!)
        .order("name");
      if (error) throw error;
      return data as Ingredient[];
    },
  });

  const upsertIngredient = useMutation({
    mutationFn: async ({ id, data }: { id?: string; data: IngredientFormData }) => {
      const payload = { ...data, restaurant_id: rid! };
      if (id) {
        const { error } = await supabase.from("ingredients").update(payload).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("ingredients").insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ingredients", rid] });
      toast({ title: "Insumo salvo com sucesso" });
    },
    onError: () => toast({ title: "Erro ao salvar insumo", variant: "destructive" }),
  });

  const deleteIngredient = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ingredients").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ingredients", rid] });
      toast({ title: "Insumo excluído" });
    },
    onError: () => toast({ title: "Erro ao excluir insumo", variant: "destructive" }),
  });

  // ── Recipes ──────────────────────────────────────────
  const recipesQuery = useQuery({
    queryKey: ["product_recipes", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data: products } = await supabase
        .from("products")
        .select("id")
        .eq("restaurant_id", rid!);
      if (!products?.length) return [] as ProductRecipe[];
      const productIds = products.map((p) => p.id);
      const { data, error } = await supabase
        .from("product_recipes")
        .select("*, ingredient:ingredients(*)")
        .in("product_id", productIds);
      if (error) throw error;
      return (data || []).map((r: any) => ({
        ...r,
        ingredient: r.ingredient as Ingredient,
      })) as ProductRecipe[];
    },
  });

  const saveRecipe = useMutation({
    mutationFn: async ({ productId, lines }: { productId: string; lines: RecipeLineData[] }) => {
      // Delete existing
      await supabase.from("product_recipes").delete().eq("product_id", productId);
      if (lines.length > 0) {
        const rows = lines.map((l) => ({ product_id: productId, ...l }));
        const { error } = await supabase.from("product_recipes").insert(rows);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["product_recipes", rid] });
      toast({ title: "Ficha técnica salva" });
    },
    onError: () => toast({ title: "Erro ao salvar ficha técnica", variant: "destructive" }),
  });

  // ── Purchases ────────────────────────────────────────
  const purchasesQuery = (start: Date, end: Date) =>
    useQuery({
      queryKey: ["stock_purchases", rid, format(start, "yyyy-MM-dd"), format(end, "yyyy-MM-dd")],
      enabled: !!rid && !!user,
      queryFn: async () => {
        const { data, error } = await supabase
          .from("stock_purchases")
          .select("*, ingredient:ingredients(name, unit)")
          .eq("restaurant_id", rid!)
          .gte("purchase_date", format(start, "yyyy-MM-dd"))
          .lte("purchase_date", format(end, "yyyy-MM-dd"))
          .order("purchase_date", { ascending: false });
        if (error) throw error;
        return (data || []).map((p: any) => ({
          ...p,
          ingredient: p.ingredient as Pick<Ingredient, "name" | "unit">,
        })) as StockPurchase[];
      },
    });

  const createPurchase = useMutation({
    mutationFn: async (data: PurchaseFormData) => {
      const total = data.quantity * data.unit_cost;
      const { error } = await supabase.from("stock_purchases").insert({
        ...data,
        total_cost: total,
        restaurant_id: rid!,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stock_purchases"] });
      qc.invalidateQueries({ queryKey: ["ingredients", rid] });
      toast({ title: "Compra registrada" });
    },
    onError: () => toast({ title: "Erro ao registrar compra", variant: "destructive" }),
  });

  const deletePurchase = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("stock_purchases").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stock_purchases"] });
      toast({ title: "Compra excluída" });
    },
    onError: () => toast({ title: "Erro ao excluir compra", variant: "destructive" }),
  });

  return {
    ingredients: ingredientsQuery.data || [],
    ingredientsLoading: ingredientsQuery.isLoading,
    upsertIngredient,
    deleteIngredient,
    recipes: recipesQuery.data || [],
    recipesLoading: recipesQuery.isLoading,
    saveRecipe,
    purchasesQuery,
    createPurchase,
    deletePurchase,
  };
}
