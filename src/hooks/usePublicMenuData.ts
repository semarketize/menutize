import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Restaurant = Tables<"restaurants">;
type Category = Tables<"categories">;
type Product = Tables<"products">;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicMenuData {
  restaurant: Restaurant;
  categories: Category[];
  products: Product[];
}

/**
 * Single hook that fetches restaurant + categories + products in parallel,
 * eliminating waterfall and duplicated requests on the public menu.
 */
export function usePublicMenuData(slugOrId: string | undefined) {
  return useQuery<PublicMenuData | null>({
    queryKey: ["public-menu-data", slugOrId],
    queryFn: async () => {
      if (!slugOrId) return null;

      const isUUID = UUID_RE.test(slugOrId);

      // Step 1: resolve restaurant (must come first to get its id)
      const restaurantQuery = isUUID
        ? supabase.from("restaurants").select("*").eq("id", slugOrId).eq("is_active", true).maybeSingle()
        : supabase.from("restaurants").select("*").eq("slug", slugOrId).eq("is_active", true).maybeSingle();

      const { data: restaurant, error: rErr } = await restaurantQuery;
      if (rErr) throw rErr;
      if (!restaurant) return null;

      // Step 2: parallel fetch of categories + products
      const [categoriesRes, productsRes] = await Promise.all([
        supabase
          .from("categories")
          .select("*")
          .eq("restaurant_id", restaurant.id)
          .eq("is_active", true)
          .order("order_index"),
        supabase
          .from("products")
          .select("*")
          .eq("restaurant_id", restaurant.id)
          .eq("is_active", true)
          .order("name"),
      ]);

      if (categoriesRes.error) throw categoriesRes.error;
      if (productsRes.error) throw productsRes.error;

      return {
        restaurant: restaurant as Restaurant,
        categories: (categoriesRes.data || []) as Category[],
        products: (productsRes.data || []) as Product[],
      };
    },
    enabled: !!slugOrId,
    staleTime: 5 * 60 * 1000, // 5 min — menu rarely changes
    gcTime: 30 * 60 * 1000, // 30 min — keep around for back-navigation
    placeholderData: keepPreviousData, // avoid skeleton flash on revisits
  });
}
