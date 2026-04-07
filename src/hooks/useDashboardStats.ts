import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { startOfDay, subDays, format } from "date-fns";

export function useDashboardStats() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  const today = startOfDay(new Date()).toISOString();
  const yesterday = startOfDay(subDays(new Date(), 1)).toISOString();
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const sevenDaysAgo = startOfDay(subDays(new Date(), 6)).toISOString();

  // Consolidated: sales today + yesterday + month in one query
  const salesQuery = useQuery({
    queryKey: ["dashboard-sales", restaurantId],
    queryFn: async () => {
      const [todayRes, yesterdayRes, monthRes] = await Promise.all([
        supabase
          .from("orders")
          .select("total_amount")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", today)
          .neq("status", "cancelled"),
        supabase
          .from("orders")
          .select("total_amount")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", yesterday)
          .lt("created_at", today)
          .neq("status", "cancelled"),
        supabase
          .from("orders")
          .select("total_amount")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", startOfMonth)
          .neq("status", "cancelled"),
      ]);
      if (todayRes.error) throw todayRes.error;
      if (yesterdayRes.error) throw yesterdayRes.error;
      if (monthRes.error) throw monthRes.error;

      return {
        salesToday: (todayRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0),
        salesYesterday: (yesterdayRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0),
        monthTotal: (monthRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0),
      };
    },
    enabled: !!restaurantId,
    staleTime: 1000 * 60 * 2,
  });

  // Consolidated: counts + rating
  const countsQuery = useQuery({
    queryKey: ["dashboard-counts", restaurantId],
    queryFn: async () => {
      const [pendingRes, productsRes, ratingsRes] = await Promise.all([
        supabase
          .from("orders")
          .select("*", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId!)
          .in("status", ["pending", "confirmed", "preparing"]),
        supabase
          .from("products")
          .select("*", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId!)
          .eq("is_active", true),
        supabase
          .from("reviews")
          .select("rating")
          .eq("restaurant_id", restaurantId!),
      ]);
      if (pendingRes.error) throw pendingRes.error;
      if (productsRes.error) throw productsRes.error;
      if (ratingsRes.error) throw ratingsRes.error;

      const ratings = ratingsRes.data || [];
      const avgRating = ratings.length > 0
        ? ratings.reduce((s, r) => s + r.rating, 0) / ratings.length
        : 0;

      return {
        pendingOrders: pendingRes.count || 0,
        activeProducts: productsRes.count || 0,
        avgRating,
      };
    },
    enabled: !!restaurantId,
    staleTime: 1000 * 60 * 2,
  });

  // Consolidated: recent orders + chart data
  const ordersQuery = useQuery({
    queryKey: ["dashboard-orders", restaurantId],
    queryFn: async () => {
      const [recentRes, chartRes] = await Promise.all([
        supabase
          .from("orders")
          .select("*")
          .eq("restaurant_id", restaurantId!)
          .order("created_at", { ascending: false })
          .limit(10),
        supabase
          .from("orders")
          .select("total_amount, created_at")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", sevenDaysAgo)
          .neq("status", "cancelled"),
      ]);
      if (recentRes.error) throw recentRes.error;
      if (chartRes.error) throw chartRes.error;

      const days: Record<string, number> = {};
      for (let i = 6; i >= 0; i--) {
        const d = format(subDays(new Date(), i), "dd/MM");
        days[d] = 0;
      }
      for (const order of chartRes.data || []) {
        const d = format(new Date(order.created_at), "dd/MM");
        if (days[d] !== undefined) days[d] += Number(order.total_amount);
      }

      return {
        recentOrders: recentRes.data || [],
        chartData: Object.entries(days).map(([date, total]) => ({ date, total })),
      };
    },
    enabled: !!restaurantId,
    staleTime: 1000 * 60 * 2,
  });

  const isError = salesQuery.isError || countsQuery.isError || ordersQuery.isError;
  const refetchAll = () => {
    salesQuery.refetch();
    countsQuery.refetch();
    ordersQuery.refetch();
  };

  return {
    salesToday: salesQuery.data?.salesToday ?? 0,
    salesYesterday: salesQuery.data?.salesYesterday ?? 0,
    pendingOrders: countsQuery.data?.pendingOrders ?? 0,
    activeProducts: countsQuery.data?.activeProducts ?? 0,
    monthTotal: salesQuery.data?.monthTotal ?? 0,
    avgRating: countsQuery.data?.avgRating ?? 0,
    recentOrders: ordersQuery.data?.recentOrders ?? [],
    chartData: ordersQuery.data?.chartData ?? [],
    isLoading: salesQuery.isLoading,
    isError,
    refetch: refetchAll,
  };
}
