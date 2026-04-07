import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfDay, subDays, format, startOfMonth } from "date-fns";

export function useSuperDashboard() {
  const totalRestaurants = useQuery({
    queryKey: ["super-total-restaurants"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("restaurants")
        .select("*", { count: "exact", head: true });
      if (error) throw error;
      return count || 0;
    },
  });

  const totalOrders = useQuery({
    queryKey: ["super-total-orders"],
    queryFn: async () => {
      const today = startOfDay(new Date()).toISOString();
      const monthStart = startOfMonth(new Date()).toISOString();

      const [todayRes, monthRes] = await Promise.all([
        supabase
          .from("orders")
          .select("total_amount")
          .gte("created_at", today)
          .neq("status", "cancelled"),
        supabase
          .from("orders")
          .select("total_amount")
          .gte("created_at", monthStart)
          .neq("status", "cancelled"),
      ]);

      if (todayRes.error) throw todayRes.error;
      if (monthRes.error) throw monthRes.error;

      return {
        todayCount: todayRes.data?.length || 0,
        todayRevenue: (todayRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0),
        monthCount: monthRes.data?.length || 0,
        monthRevenue: (monthRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0),
      };
    },
  });

  const chartData = useQuery({
    queryKey: ["super-chart"],
    queryFn: async () => {
      const thirtyDaysAgo = startOfDay(subDays(new Date(), 29)).toISOString();
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, created_at")
        .gte("created_at", thirtyDaysAgo)
        .neq("status", "cancelled");
      if (error) throw error;

      const days: Record<string, number> = {};
      for (let i = 29; i >= 0; i--) {
        days[format(subDays(new Date(), i), "dd/MM")] = 0;
      }
      for (const order of data || []) {
        const d = format(new Date(order.created_at), "dd/MM");
        if (days[d] !== undefined) days[d] += Number(order.total_amount);
      }
      return Object.entries(days).map(([date, total]) => ({ date, total }));
    },
  });

  return {
    totalRestaurants: totalRestaurants.data ?? 0,
    ordersToday: totalOrders.data?.todayCount ?? 0,
    revenueToday: totalOrders.data?.todayRevenue ?? 0,
    ordersMonth: totalOrders.data?.monthCount ?? 0,
    revenueMonth: totalOrders.data?.monthRevenue ?? 0,
    chartData: chartData.data ?? [],
    isLoading: totalRestaurants.isLoading || totalOrders.isLoading,
  };
}

export function useSuperRestaurants() {
  return useQuery({
    queryKey: ["super-restaurants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperOrders(filters?: {
  restaurantId?: string;
  status?: string;
  orderType?: string;
}) {
  type OrderStatus = "pending" | "confirmed" | "preparing" | "ready" | "delivered" | "cancelled";
  type OrderType = "delivery" | "pickup" | "dine_in";
  return useQuery({
    queryKey: ["super-orders", filters],
    queryFn: async () => {
      let query = supabase
        .from("orders")
        .select("*, restaurants!inner(name)")
        .order("created_at", { ascending: false })
        .limit(200);

      if (filters?.restaurantId) query = query.eq("restaurant_id", filters.restaurantId);
      if (filters?.status) query = query.eq("status", filters.status as OrderStatus);
      if (filters?.orderType) query = query.eq("order_type", filters.orderType as OrderType);

      const { data, error } = await query;
      if (error) throw error;
      return data || [];
    },
  });
}

export function useSuperUsers() {
  return useQuery({
    queryKey: ["super-users"],
    queryFn: async () => {
      // Get profiles and roles
      const [profilesRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("user_roles").select("*"),
      ]);
      if (profilesRes.error) throw profilesRes.error;
      if (rolesRes.error) throw rolesRes.error;

      // Get auth users via edge function
      let authUsers: Array<{
        id: string;
        email: string;
        created_at: string;
        last_sign_in_at: string | null;
        banned_until: string | null;
      }> = [];
      try {
        const { data } = await supabase.functions.invoke("admin-users");
        authUsers = data?.users || [];
      } catch {
        // Edge function may not be ready yet
      }

      const rolesMap = new Map<string, string[]>();
      for (const r of rolesRes.data || []) {
        const existing = rolesMap.get(r.user_id) || [];
        existing.push(r.role);
        rolesMap.set(r.user_id, existing);
      }

      const authMap = new Map(authUsers.map((u) => [u.id, u]));

      return (profilesRes.data || []).map((p) => ({
        ...p,
        roles: rolesMap.get(p.user_id) || [],
        email: authMap.get(p.user_id)?.email || null,
        last_sign_in_at: authMap.get(p.user_id)?.last_sign_in_at || null,
        banned_until: authMap.get(p.user_id)?.banned_until || null,
      }));
    },
  });
}
