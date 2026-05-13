import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { filterScheduledBanners, type MenuBanner } from "@/hooks/useMenuBanners";

type Restaurant = Tables<"restaurants">;
type Category = Tables<"categories">;
type Product = Tables<"products">;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PublicMenuData {
  restaurant: Restaurant;
  categories: Category[];
  products: Product[];
  banners: MenuBanner[];
  fetchedAt: string;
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
      const client = supabase as any;
      const restaurantQuery = isUUID
        ? client.from("restaurants_public").select("*").eq("id", slugOrId).maybeSingle()
        : client.from("restaurants_public").select("*").eq("slug", slugOrId).maybeSingle();

      const { data: restaurant, error: rErr } = await restaurantQuery as any;
      if (rErr) throw rErr;
      if (!restaurant) return null;

      // Step 2: parallel fetch of categories + products + banners
      const [categoriesRes, productsRes, bannersRes] = await Promise.all([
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
        supabase
          .from("menu_banners")
          .select("*")
          .eq("restaurant_id", restaurant.id)
          .eq("is_active", true)
          .order("order_index", { ascending: true }),
      ]);

      if (categoriesRes.error) throw categoriesRes.error;
      if (productsRes.error) throw productsRes.error;
      if (bannersRes.error) {
        console.warn("[public-menu-data] menu banners unavailable", bannersRes.error.message);
      }

      return {
        restaurant: restaurant as Restaurant,
        categories: (categoriesRes.data || []) as Category[],
        products: (productsRes.data || []) as Product[],
        banners: filterScheduledBanners((bannersRes.data || []) as MenuBanner[]),
        fetchedAt: new Date().toISOString(),
      };
    },
    enabled: !!slugOrId,
    staleTime: 5 * 60 * 1000, // 5 min — menu rarely changes
    gcTime: 30 * 60 * 1000, // 30 min — keep around for back-navigation
    placeholderData: keepPreviousData, // avoid skeleton flash on revisits
    retry: (failureCount, error: any) => {
      const message = error?.message?.toLowerCase?.() || "";
      if (message.includes("not found") || message.includes("row level security")) return false;
      return failureCount < 2;
    },
  });
}
