import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfDay, startOfMonth, subDays } from "date-fns";
import type { StatsPeriod } from "./useDriverStats";

function getPeriodStart(period: StatsPeriod): Date | null {
  const now = new Date();
  switch (period) {
    case "today": return startOfDay(now);
    case "7d": return startOfDay(subDays(now, 7));
    case "30d": return startOfDay(subDays(now, 30));
    case "month": return startOfMonth(now);
    case "all":
    default: return null;
  }
}

export type DriverOrderFilter = {
  period: StatsPeriod;
  status?: "all" | "delivered" | "out_for_delivery" | "cancelled";
};

export function useDriverOrders(
  restaurantId: string | undefined,
  driverId: string | undefined,
  filters: DriverOrderFilter,
  enabled = true,
) {
  return useQuery({
    queryKey: ["driver-orders", restaurantId, driverId, filters.period, filters.status],
    queryFn: async () => {
      let query = supabase
        .from("orders")
        .select("id, order_number, status, customer_name, customer_phone, delivery_neighborhood, delivery_address, delivery_fee, total_amount, created_at")
        .eq("restaurant_id", restaurantId!)
        .eq("driver_id", driverId!)
        .order("created_at", { ascending: false });

      const start = getPeriodStart(filters.period);
      if (start) query = query.gte("created_at", start.toISOString());

      if (filters.status && filters.status !== "all") {
        query = query.eq("status", filters.status);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurantId && !!driverId && enabled,
    staleTime: 30_000,
  });
}

export function useDriverLifetimeStats(restaurantId: string | undefined, driverId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["driver-lifetime", restaurantId, driverId],
    queryFn: async () => {
      const { data: orders, error } = await supabase
        .from("orders")
        .select("id, status, delivery_fee, created_at")
        .eq("restaurant_id", restaurantId!)
        .eq("driver_id", driverId!);
      if (error) throw error;

      const delivered = (orders || []).filter((o) => o.status === "delivered");
      const totalEarned = delivered.reduce((s, o) => s + Number(o.delivery_fee || 0), 0);

      // reviews for these orders
      const orderIds = delivered.map((o) => o.id);
      let avgRating = 0;
      let ratingCount = 0;
      if (orderIds.length > 0) {
        const { data: reviews } = await supabase
          .from("reviews")
          .select("rating")
          .in("order_id", orderIds);
        if (reviews && reviews.length > 0) {
          avgRating = reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length;
          ratingCount = reviews.length;
        }
      }

      // daily counts (last 30 days)
      const now = new Date();
      const start = subDays(now, 29);
      const dailyMap = new Map<string, number>();
      for (let i = 0; i < 30; i++) {
        const d = subDays(now, 29 - i);
        dailyMap.set(d.toISOString().slice(0, 10), 0);
      }
      for (const o of delivered) {
        const k = new Date(o.created_at).toISOString().slice(0, 10);
        if (dailyMap.has(k)) dailyMap.set(k, (dailyMap.get(k) || 0) + 1);
      }
      const daily = Array.from(dailyMap.entries()).map(([date, count]) => ({
        date: date.slice(5), // MM-DD
        count,
      }));

      return {
        totalDelivered: delivered.length,
        totalEarned,
        avgRating,
        ratingCount,
        daily,
      };
    },
    enabled: !!restaurantId && !!driverId && enabled,
    staleTime: 60_000,
  });
}
