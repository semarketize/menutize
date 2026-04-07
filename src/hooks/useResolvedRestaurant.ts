import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Restaurant = Tables<"restaurants">;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useResolvedRestaurant(slugOrId: string | undefined) {
  return useQuery({
    queryKey: ["resolved-restaurant", slugOrId],
    queryFn: async () => {
      const cols = "id,name,slug,description,logo_url,banner_url,phone,address,payment_methods,custom_payment_method,delivery_mode,minimum_order_value,delivery_time_min,delivery_time_max,pickup_time_min,pickup_time_max,delivery_zones,working_hours,manually_closed,is_active,theme_primary_color,theme_secondary_color,theme_bg_color,total_tables,waiter_access_enabled,owner_id,loyalty_enabled,loyalty_orders_required,loyalty_discount_type,loyalty_discount_value,created_at,updated_at,facebook_pixel_id,gtm_id";
      const isUUID = UUID_RE.test(slugOrId!);
      const query = isUUID
        ? supabase.from("restaurants").select(cols).eq("id", slugOrId!).eq("is_active", true).single()
        : supabase.from("restaurants").select(cols).eq("slug", slugOrId!).eq("is_active", true).single();
      const { data, error } = await query;
      if (error) throw error;
      return data as Restaurant;
    },
    enabled: !!slugOrId,
  });
}
