import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { startOfDay, subDays, format, startOfMonth } from "date-fns";

export type SuperRestaurantRecord = {
  id: string;
  name: string;
  phone: string;
  slug?: string;
  created_at: string;
  is_active: boolean | null;
  cnpj?: string | null;
  address?: string | null;
  description?: string | null;
  delivery_mode?: string | null;
};

export function useSuperDashboard() {
  const totalRestaurants = useQuery({
    queryKey: ["super-total-restaurants"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("id, is_active");
      if (error) throw error;

      const restaurants = data || [];
      return {
        total: restaurants.length,
        active: restaurants.filter((restaurant) => restaurant.is_active).length,
      };
    },
  });

  const totalOrders = useQuery({
    queryKey: ["super-total-orders"],
    queryFn: async () => {
      const today = startOfDay(new Date()).toISOString();
      const monthStart = startOfMonth(new Date()).toISOString();
      const previousMonthStart = startOfMonth(subDays(new Date(), 31)).toISOString();

      const [todayRes, monthRes, previousMonthRes] = await Promise.all([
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
        supabase
          .from("orders")
          .select("total_amount")
          .gte("created_at", previousMonthStart)
          .lt("created_at", monthStart)
          .neq("status", "cancelled"),
      ]);

      if (todayRes.error) throw todayRes.error;
      if (monthRes.error) throw monthRes.error;
      if (previousMonthRes.error) throw previousMonthRes.error;

      const todayRevenue = (todayRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0);
      const monthRevenue = (monthRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0);
      const previousMonthRevenue = (previousMonthRes.data || []).reduce((s, o) => s + Number(o.total_amount), 0);
      const todayCount = todayRes.data?.length || 0;
      const monthCount = monthRes.data?.length || 0;
      const previousMonthCount = previousMonthRes.data?.length || 0;

      return {
        todayCount,
        todayRevenue,
        monthCount,
        monthRevenue,
        previousMonthCount,
        previousMonthRevenue,
        averageTicket: monthCount > 0 ? monthRevenue / monthCount : 0,
        growthRate: previousMonthRevenue > 0
          ? ((monthRevenue - previousMonthRevenue) / previousMonthRevenue) * 100
          : monthRevenue > 0
            ? 100
            : 0,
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

      const days: Record<string, { total: number; orders: number }> = {};
      for (let i = 29; i >= 0; i--) {
        days[format(subDays(new Date(), i), "dd/MM")] = { total: 0, orders: 0 };
      }
      for (const order of data || []) {
        const d = format(new Date(order.created_at), "dd/MM");
        if (days[d] !== undefined) {
          days[d].total += Number(order.total_amount);
          days[d].orders += 1;
        }
      }

      return Object.entries(days).map(([date, values]) => ({
        date,
        total: values.total,
        orders: values.orders,
      }));
    },
  });

  return {
    totalRestaurants: totalRestaurants.data?.total ?? 0,
    activeRestaurants: totalRestaurants.data?.active ?? 0,
    ordersToday: totalOrders.data?.todayCount ?? 0,
    revenueToday: totalOrders.data?.todayRevenue ?? 0,
    ordersMonth: totalOrders.data?.monthCount ?? 0,
    revenueMonth: totalOrders.data?.monthRevenue ?? 0,
    previousMonthRevenue: totalOrders.data?.previousMonthRevenue ?? 0,
    previousMonthOrders: totalOrders.data?.previousMonthCount ?? 0,
    averageTicket: totalOrders.data?.averageTicket ?? 0,
    growthRate: totalOrders.data?.growthRate ?? 0,
    chartData: chartData.data ?? [],
    isLoading: totalRestaurants.isLoading || totalOrders.isLoading || chartData.isLoading,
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
      return (data || []) as SuperRestaurantRecord[];
    },
  });
}

export function useSuperWhatsAppOperations() {
  return useQuery({
    queryKey: ["super-whatsapp-operations"],
    queryFn: async () => {
      const [restaurantsRes, integrationsRes, providerEventsRes, customerMessagesRes] = await Promise.all([
        supabase
          .from("restaurants")
          .select("id, name, slug, is_active, created_at")
          .order("name", { ascending: true }),
        supabase
          .from("whatsapp_integrations")
          .select("*")
          .order("updated_at", { ascending: false }),
        supabase
          .from("whatsapp_messages_log")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60),
        supabase
          .from("customer_messages")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(60),
      ]);

      if (restaurantsRes.error) throw restaurantsRes.error;
      if (integrationsRes.error) throw integrationsRes.error;
      if (providerEventsRes.error) throw providerEventsRes.error;
      if (customerMessagesRes.error) throw customerMessagesRes.error;

      const restaurants = restaurantsRes.data || [];
      const integrations = integrationsRes.data || [];
      const providerEvents = providerEventsRes.data || [];
      const customerMessages = customerMessagesRes.data || [];

      const restaurantsMap = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));

      const integrationsWithRestaurant = integrations.map((integration) => {
        const restaurant = restaurantsMap.get(integration.restaurant_id);
        const configured = !!integration.provider_instance_id && !!integration.provider_client_token && !!integration.provider_token;
        const connectionStatus = integration.connection_status || integration.status || "not_configured";

        return {
          ...integration,
          provider: "zapi",
          restaurant_name: restaurant?.name ?? "Restaurante não encontrado",
          restaurant_slug: restaurant?.slug ?? null,
          restaurant_active: restaurant?.is_active ?? false,
          configured,
          connection_status: connectionStatus,
        };
      });

      const recentEvents = [
        ...providerEvents.map((event) => ({
          id: `provider-${event.id}`,
          source: "provider" as const,
          created_at: event.created_at,
          restaurant_id: event.restaurant_id,
          restaurant_name: restaurantsMap.get(event.restaurant_id)?.name ?? "Restaurante não encontrado",
          phone: event.to_phone,
          direction: event.direction,
          status: event.status,
          provider_status: event.provider_status,
          error_message: event.error_message,
          provider_message_id: event.provider_message_id,
          summary: event.template_name || event.caption || event.message_type,
          payload_preview: event.raw_response ?? event.payload,
        })),
        ...customerMessages.map((message) => ({
          id: `message-${message.id}`,
          source: "conversation" as const,
          created_at: message.created_at,
          restaurant_id: message.restaurant_id,
          restaurant_name: restaurantsMap.get(message.restaurant_id)?.name ?? "Restaurante não encontrado",
          phone: message.customer_phone,
          direction: message.direction,
          status: message.status,
          provider_status: null,
          error_message: null,
          provider_message_id: message.source_id,
          summary: message.message_text,
          payload_preview: null,
        })),
      ]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 100);

      return {
        restaurants,
        integrations: integrationsWithRestaurant,
        configuredRestaurants: integrationsWithRestaurant.filter((integration) => integration.configured),
        recentEvents,
        counts: {
          configured: integrationsWithRestaurant.filter((integration) => integration.configured).length,
          pending: restaurants.length - integrationsWithRestaurant.filter((integration) => integration.configured).length,
          connected: integrationsWithRestaurant.filter((integration) => integration.connection_status === "connected").length,
          error: integrationsWithRestaurant.filter((integration) => integration.connection_status === "error").length,
        },
      };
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
      const [profilesRes, rolesRes] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("user_roles").select("*"),
      ]);
      if (profilesRes.error) throw profilesRes.error;
      if (rolesRes.error) throw rolesRes.error;

      let authUsers: Array<{
        id: string;
        email: string;
        created_at: string;
        last_sign_in_at: string | null;
        banned_until: string | null;
        requires_password_setup?: boolean;
        invited_by_super_admin?: boolean;
      }> = [];
      try {
        const { data, error } = await supabase.functions.invoke("admin-users", {
          method: "GET",
        });
        if (error) throw error;
        authUsers = data?.users || [];
      } catch {
      }

      const rolesMap = new Map<string, string[]>();
      for (const r of rolesRes.data || []) {
        const existing = rolesMap.get(r.user_id) || [];
        existing.push(r.role);
        rolesMap.set(r.user_id, existing);
      }

      const authMap = new Map(authUsers.map((u) => [u.id, u]));
      const profiles = profilesRes.data || [];
      const profileMap = new Map(profiles.map((profile) => [profile.user_id, profile]));
      const userIds = Array.from(new Set([...profiles.map((profile) => profile.user_id), ...authUsers.map((authUser) => authUser.id)]));

      return userIds.map((userId) => {
        const profile = profileMap.get(userId);
        const authUser = authMap.get(userId);
        const roles = rolesMap.get(userId) || [];
        const invitedBySuperAdmin = authUser?.invited_by_super_admin || false;

        return {
          id: profile?.id || userId,
          user_id: userId,
          full_name: profile?.full_name || authUser?.email || "—",
          avatar_url: profile?.avatar_url || null,
          created_at: profile?.created_at || authUser?.created_at || new Date().toISOString(),
          updated_at: profile?.updated_at || profile?.created_at || authUser?.created_at || new Date().toISOString(),
          roles,
          email: authUser?.email || null,
          last_sign_in_at: authUser?.last_sign_in_at || null,
          banned_until: authUser?.banned_until || null,
          requires_password_setup: authUser?.requires_password_setup || false,
          invited_by_super_admin: invitedBySuperAdmin,
          provisioning_inconsistent: invitedBySuperAdmin && (!roles.includes("admin") || !profile),
        };
      });
    },
  });
}
