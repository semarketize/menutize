import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

type Restaurant = Tables<"restaurants">;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function useResolvedRestaurant(slugOrId: string | undefined) {
  return useQuery({
    queryKey: ["resolved-restaurant", slugOrId],
    queryFn: async () => {
      const client = supabase as any;
      const isUUID = UUID_RE.test(slugOrId!);
      const query = isUUID
        ? client.from("restaurants_public").select("*").eq("id", slugOrId!).maybeSingle()
        : client.from("restaurants_public").select("*").eq("slug", slugOrId!).maybeSingle();
      const { data, error } = await query;
      if (error) throw error;
      return data as unknown as Restaurant;
    },
    enabled: !!slugOrId,
  });
}
