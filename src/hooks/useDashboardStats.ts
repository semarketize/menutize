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

  const salesToday = useQuery({
    queryKey: ["dashboard-sales-today", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount")
        .eq("restaurant_id", restaurantId!)
        .gte("created_at", today)
        .neq("status", "cancelled");
      if (error) throw error;
      return (data || []).reduce((sum, o) => sum + Number(o.total_amount), 0);
    },
    enabled: !!restaurantId,
  });

  const salesYesterdayQuery = useQuery({
    queryKey: ["dashboard-sales-yesterday", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount")
        .eq("restaurant_id", restaurantId!)
        .gte("created_at", yesterday)
        .lt("created_at", today)
        .neq("status", "cancelled");
      if (error) throw error;
      return (data || []).reduce((sum, o) => sum + Number(o.total_amount), 0);
    },
    enabled: !!restaurantId,
  });

  const pendingOrders = useQuery({
    queryKey: ["dashboard-pending", restaurantId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("orders")
        .select("*", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId!)
        .in("status", ["pending", "confirmed", "preparing"]);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!restaurantId,
  });

  const activeProducts = useQuery({
    queryKey: ["dashboard-products", restaurantId],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("products")
        .select("*", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId!)
        .eq("is_active", true);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!restaurantId,
  });

  const monthTotal = useQuery({
    queryKey: ["dashboard-month", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount")
        .eq("restaurant_id", restaurantId!)
        .gte("created_at", startOfMonth)
        .neq("status", "cancelled");
      if (error) throw error;
      return (data || []).reduce((sum, o) => sum + Number(o.total_amount), 0);
    },
    enabled: !!restaurantId,
  });

  const recentOrders = useQuery({
    queryKey: ["dashboard-recent", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurantId,
  });

  const avgRatingQuery = useQuery({
    queryKey: ["dashboard-avg-rating", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reviews")
        .select("rating")
        .eq("restaurant_id", restaurantId!);
      if (error) throw error;
      if (!data || data.length === 0) return 0;
      return data.reduce((sum, r) => sum + r.rating, 0) / data.length;
    },
    enabled: !!restaurantId,
  });

  const salesChart = useQuery({
    queryKey: ["dashboard-chart", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, created_at")
        .eq("restaurant_id", restaurantId!)
        .gte("created_at", sevenDaysAgo)
        .neq("status", "cancelled");
      if (error) throw error;

      const days: Record<string, number> = {};
      for (let i = 6; i >= 0; i--) {
        const d = format(subDays(new Date(), i), "dd/MM");
        days[d] = 0;
      }
      for (const order of data || []) {
        const d = format(new Date(order.created_at), "dd/MM");
        if (days[d] !== undefined) days[d] += Number(order.total_amount);
      }
      return Object.entries(days).map(([date, total]) => ({ date, total }));
    },
    enabled: !!restaurantId,
  });

  const isError = salesToday.isError || pendingOrders.isError || activeProducts.isError || monthTotal.isError || recentOrders.isError || salesChart.isError;
  const refetchAll = () => {
    salesToday.refetch();
    salesYesterdayQuery.refetch();
    pendingOrders.refetch();
    activeProducts.refetch();
    monthTotal.refetch();
    recentOrders.refetch();
    salesChart.refetch();
    avgRatingQuery.refetch();
  };

  return {
    salesToday: salesToday.data ?? 0,
    salesYesterday: salesYesterdayQuery.data ?? 0,
    pendingOrders: pendingOrders.data ?? 0,
    activeProducts: activeProducts.data ?? 0,
    monthTotal: monthTotal.data ?? 0,
    avgRating: avgRatingQuery.data ?? 0,
    recentOrders: recentOrders.data ?? [],
    chartData: salesChart.data ?? [],
    isLoading: salesToday.isLoading,
    isError,
    refetch: refetchAll,
  };
}
