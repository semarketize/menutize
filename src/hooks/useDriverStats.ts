import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfDay, startOfMonth, subDays } from "date-fns";

export type StatsPeriod = "today" | "7d" | "30d" | "month" | "all";

export type DriverStats = {
  delivered: number;
  inRoute: number;
  totalEarned: number;
  avgTicket: number;
};

function getPeriodStart(period: StatsPeriod): Date | null {
  const now = new Date();
  switch (period) {
    case "today":
      return startOfDay(now);
    case "7d":
      return startOfDay(subDays(now, 7));
    case "30d":
      return startOfDay(subDays(now, 30));
    case "month":
      return startOfMonth(now);
    case "all":
    default:
      return null;
  }
}

export function useDriverStats(restaurantId: string | undefined, period: StatsPeriod, enabled = true) {
  return useQuery({
    queryKey: ["driver-stats", restaurantId, period],
    queryFn: async () => {
      let query = supabase
        .from("orders")
        .select("id, driver_id, status, delivery_fee, total_amount, created_at")
        .eq("restaurant_id", restaurantId!)
        .not("driver_id", "is", null);

      const start = getPeriodStart(period);
      if (start) query = query.gte("created_at", start.toISOString());

      const { data, error } = await query;
      if (error) throw error;

      const byDriver = new Map<string, DriverStats>();
      let totalDelivered = 0;
      let totalEarned = 0;

      for (const o of data || []) {
        const id = o.driver_id as string;
        if (!byDriver.has(id)) byDriver.set(id, { delivered: 0, inRoute: 0, totalEarned: 0, avgTicket: 0 });
        const s = byDriver.get(id)!;
        if (o.status === "delivered") {
          s.delivered++;
          s.totalEarned += Number(o.delivery_fee || 0);
          s.avgTicket += Number(o.total_amount || 0);
          totalDelivered++;
          totalEarned += Number(o.delivery_fee || 0);
        } else if (o.status === "out_for_delivery") {
          s.inRoute++;
        }
      }

      // finalize avg ticket
      for (const [, s] of byDriver) {
        s.avgTicket = s.delivered > 0 ? s.avgTicket / s.delivered : 0;
      }

      // top driver
      let topDriverId: string | null = null;
      let topCount = 0;
      for (const [id, s] of byDriver) {
        if (s.delivered > topCount) {
          topCount = s.delivered;
          topDriverId = id;
        }
      }

      return {
        byDriver,
        totalDelivered,
        totalEarned,
        topDriverId,
        topDriverCount: topCount,
      };
    },
    enabled: !!restaurantId && enabled,
    staleTime: 60_000,
  });
}
