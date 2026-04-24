import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { startOfDay, subDays, format } from "date-fns";
import { useState, useEffect } from "react";
import { isRevenueOrder } from "@/lib/order-revenue";

type TopProduct = { name: string; quantity: number; revenue: number };
type OrdersByType = Record<string, { count: number; total: number }>;
type OrdersByPayment = Record<string, { count: number; total: number }>;

export function useDashboardStats() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;
  const queryClient = useQueryClient();
  const [topPeriod, setTopPeriod] = useState<"today" | "7days" | "30days">("7days");

  // Realtime subscription for orders — auto-refresh financial summary
  useEffect(() => {
    if (!restaurantId) return;

    const channel = supabase
      .channel(`dashboard-orders-rt-${restaurantId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          queryClient.invalidateQueries({ queryKey: ["dashboard-sales", restaurantId] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-counts", restaurantId] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-orders", restaurantId] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-analytics", restaurantId] });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurantId, queryClient]);

  const today = startOfDay(new Date()).toISOString();
  const yesterday = startOfDay(subDays(new Date(), 1)).toISOString();
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString();
  const sevenDaysAgo = startOfDay(subDays(new Date(), 6)).toISOString();

  const topPeriodStart = topPeriod === "today" ? today
    : topPeriod === "7days" ? sevenDaysAgo
    : startOfMonth;

  // Consolidated: sales today + yesterday + month in one query
  const salesQuery = useQuery({
    queryKey: ["dashboard-sales", restaurantId],
    queryFn: async () => {
      const [todayRes, yesterdayRes, monthRes, todayDetailRes] = await Promise.all([
        supabase
          .from("orders")
          .select("total_amount, status, payment_status, payment_method")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", today),
        supabase
          .from("orders")
          .select("total_amount, status, payment_status, payment_method")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", yesterday)
          .lt("created_at", today),
        supabase
          .from("orders")
          .select("total_amount, status, payment_status, payment_method")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", startOfMonth),
        supabase
          .from("orders")
          .select("total_amount, delivery_fee, payment_method, order_type, status, payment_status")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", today),
      ]);
      if (todayRes.error) throw todayRes.error;
      if (yesterdayRes.error) throw yesterdayRes.error;
      if (monthRes.error) throw monthRes.error;
      if (todayDetailRes.error) throw todayDetailRes.error;

      const todayAll = todayDetailRes.data || [];
      // Receita = pagos online OU pagos offline finalizados.
      const todayActive = todayAll.filter(isRevenueOrder);
      const todayCancelled = todayAll.filter(o => o.status === "cancelled");

      // Today financial summary
      const todayGross = todayActive.reduce((s, o) => s + Number(o.total_amount), 0);
      const todayDeliveryFees = todayActive.reduce((s, o) => s + Number(o.delivery_fee || 0), 0);
      const todayNet = todayGross - todayDeliveryFees;
      const todayCancelledTotal = todayCancelled.reduce((s, o) => s + Number(o.total_amount), 0);

      const todayByPayment: Record<string, number> = {};
      todayActive.forEach(o => {
        const m = o.payment_method || "other";
        todayByPayment[m] = (todayByPayment[m] || 0) + Number(o.total_amount);
      });

      const todayByChannel: Record<string, number> = {};
      todayActive.forEach(o => {
        todayByChannel[o.order_type] = (todayByChannel[o.order_type] || 0) + Number(o.total_amount);
      });

      return {
        salesToday: todayGross,
        ordersToday: todayActive.length,
        avgTicket: todayActive.length > 0 ? todayGross / todayActive.length : 0,
        salesYesterday: (yesterdayRes.data || []).filter(isRevenueOrder).reduce((s, o) => s + Number(o.total_amount), 0),
        monthTotal: (monthRes.data || []).filter(isRevenueOrder).reduce((s, o) => s + Number(o.total_amount), 0),
        todayFinancial: {
          gross: todayGross,
          net: todayNet,
          deliveryFees: todayDeliveryFees,
          cancelledCount: todayCancelled.length,
          cancelledTotal: todayCancelledTotal,
          totalOrders: todayAll.length,
          activeOrders: todayActive.length,
          byPayment: todayByPayment,
          byChannel: todayByChannel,
        },
      };
    },
    enabled: !!restaurantId,
    staleTime: 1000 * 60 * 2,
  });

  // Counts + rating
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

  // Recent orders + chart data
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
          .select("total_amount, created_at, status, payment_status, payment_method")
          .eq("restaurant_id", restaurantId!)
          .gte("created_at", sevenDaysAgo),
      ]);
      if (recentRes.error) throw recentRes.error;
      if (chartRes.error) throw chartRes.error;

      const days: Record<string, number> = {};
      for (let i = 6; i >= 0; i--) {
        const d = format(subDays(new Date(), i), "dd/MM");
        days[d] = 0;
      }
      for (const order of (chartRes.data || []).filter(isRevenueOrder)) {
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

  // Month orders for analytics (type, payment, top products)
  const analyticsQuery = useQuery({
    queryKey: ["dashboard-analytics", restaurantId, topPeriod],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("items, order_type, payment_method, total_amount, status, payment_status")
        .eq("restaurant_id", restaurantId!)
        .gte("created_at", topPeriodStart);

      if (error) throw error;
      const orders = (data || []).filter(isRevenueOrder);

      // Top products from JSONB items
      const productMap = new Map<string, { quantity: number; revenue: number }>();
      for (const order of orders) {
        const items = Array.isArray(order.items) ? order.items : [];
        for (const item of items as any[]) {
          const name = item.name || item.product_name || "Desconhecido";
          const qty = Number(item.quantity) || 1;
          const price = Number(item.price || item.unit_price || 0) * qty;
          const existing = productMap.get(name) || { quantity: 0, revenue: 0 };
          productMap.set(name, { quantity: existing.quantity + qty, revenue: existing.revenue + price });
        }
      }
      const topProducts: TopProduct[] = [...productMap.entries()]
        .map(([name, v]) => ({ name, ...v }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);

      // Orders by type
      const ordersByType: OrdersByType = {};
      for (const o of orders) {
        const t = o.order_type || "other";
        if (!ordersByType[t]) ordersByType[t] = { count: 0, total: 0 };
        ordersByType[t].count++;
        ordersByType[t].total += Number(o.total_amount);
      }

      // Orders by payment
      const ordersByPayment: OrdersByPayment = {};
      for (const o of orders) {
        const p = o.payment_method || "não informado";
        if (!ordersByPayment[p]) ordersByPayment[p] = { count: 0, total: 0 };
        ordersByPayment[p].count++;
        ordersByPayment[p].total += Number(o.total_amount);
      }

      return { topProducts, ordersByType, ordersByPayment };
    },
    enabled: !!restaurantId,
    staleTime: 1000 * 60 * 2,
  });

  const isError = salesQuery.isError || countsQuery.isError || ordersQuery.isError || analyticsQuery.isError;
  const refetchAll = () => {
    salesQuery.refetch();
    countsQuery.refetch();
    ordersQuery.refetch();
    analyticsQuery.refetch();
  };

  return {
    salesToday: salesQuery.data?.salesToday ?? 0,
    salesYesterday: salesQuery.data?.salesYesterday ?? 0,
    ordersToday: salesQuery.data?.ordersToday ?? 0,
    avgTicket: salesQuery.data?.avgTicket ?? 0,
    pendingOrders: countsQuery.data?.pendingOrders ?? 0,
    activeProducts: countsQuery.data?.activeProducts ?? 0,
    monthTotal: salesQuery.data?.monthTotal ?? 0,
    avgRating: countsQuery.data?.avgRating ?? 0,
    recentOrders: ordersQuery.data?.recentOrders ?? [],
    chartData: ordersQuery.data?.chartData ?? [],
    topProducts: analyticsQuery.data?.topProducts ?? [],
    ordersByType: analyticsQuery.data?.ordersByType ?? {},
    ordersByPayment: analyticsQuery.data?.ordersByPayment ?? {},
    todayFinancial: salesQuery.data?.todayFinancial ?? {
      gross: 0, net: 0, deliveryFees: 0, cancelledCount: 0, cancelledTotal: 0,
      totalOrders: 0, activeOrders: 0, byPayment: {}, byChannel: {},
    },
    topPeriod,
    setTopPeriod,
    isLoading: salesQuery.isLoading,
    isError,
    refetch: refetchAll,
  };
}
