import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfDay,
  format,
  isWithinInterval,
  startOfDay,
  startOfMonth,
  subDays,
} from "date-fns";
import { ptBR } from "date-fns/locale";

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

export type SuperDashboardPeriodPreset = "today" | "yesterday" | "7d" | "14d" | "30d" | "60d" | "90d" | "max" | "custom";

export type SuperDashboardPeriodFilter =
  | { preset: Exclude<SuperDashboardPeriodPreset, "custom"> }
  | { preset: "custom"; startDate: Date | string; endDate: Date | string };

type DashboardGranularity = "day" | "month";

type ResolvedDashboardPeriod = {
  startDate: Date;
  endDate: Date;
  previousStartDate: Date | null;
  previousEndDate: Date | null;
  durationDays: number;
  hasComparison: boolean;
  granularity: DashboardGranularity;
  currentLabel: string;
  previousLabel: string;
  comparisonLabel: string;
  summaryLabel: string;
  isMax: boolean;
};

const DASHBOARD_PRESET_DAYS: Record<Exclude<SuperDashboardPeriodPreset, "max" | "custom" | "today" | "yesterday">, number> = {
  "7d": 7,
  "14d": 14,
  "30d": 30,
  "60d": 60,
  "90d": 90,
};

function normalizeStartDate(value: Date | string) {
  return startOfDay(typeof value === "string" ? new Date(value) : value);
}

function normalizeEndDate(value: Date | string) {
  return endOfDay(typeof value === "string" ? new Date(value) : value);
}

function formatRangeLabel(startDate: Date, endDate: Date) {
  return `${format(startDate, "dd MMM", { locale: ptBR })} — ${format(endDate, "dd MMM yyyy", { locale: ptBR })}`;
}

function resolveDashboardPeriod(filter: SuperDashboardPeriodFilter, earliestOrderDate?: Date | null): ResolvedDashboardPeriod {
  const now = new Date();

  if (filter.preset === "max") {
    const startDate = earliestOrderDate ? startOfDay(earliestOrderDate) : startOfDay(now);
    const endDate = endOfDay(now);
    const durationDays = Math.max(differenceInCalendarDays(endDate, startDate) + 1, 1);

    return {
      startDate,
      endDate,
      previousStartDate: null,
      previousEndDate: null,
      durationDays,
      hasComparison: false,
      granularity: durationDays > 120 ? "month" : "day",
      currentLabel: "Histórico completo",
      previousLabel: "Sem período equivalente",
      comparisonLabel: "Comparativo indisponível",
      summaryLabel: earliestOrderDate ? `Base completa desde ${format(startDate, "dd MMM yyyy", { locale: ptBR })}` : "Base histórica sem pedidos",
      isMax: true,
    };
  }

  let startDate: Date;
  let endDate: Date;

  if (filter.preset === "custom") {
    startDate = normalizeStartDate(filter.startDate);
    endDate = normalizeEndDate(filter.endDate);
  } else if (filter.preset === "today") {
    startDate = startOfDay(now);
    endDate = endOfDay(now);
  } else if (filter.preset === "yesterday") {
    startDate = startOfDay(subDays(now, 1));
    endDate = endOfDay(subDays(now, 1));
  } else {
    const days = DASHBOARD_PRESET_DAYS[filter.preset];
    endDate = endOfDay(now);
    startDate = startOfDay(subDays(endDate, days - 1));
  }

  const durationDays = Math.max(differenceInCalendarDays(endDate, startDate) + 1, 1);
  const previousEndDate = endOfDay(subDays(startDate, 1));
  const previousStartDate = startOfDay(subDays(startDate, durationDays));
  const summaryLabel = filter.preset === "custom"
    ? formatRangeLabel(startDate, endDate)
    : filter.preset === "today"
      ? "Hoje"
      : filter.preset === "yesterday"
        ? "Ontem"
        : `Últimos ${durationDays} dias`;
  const previousLabel = filter.preset === "custom"
    ? "Período anterior equivalente"
    : filter.preset === "today"
      ? "Ontem"
      : filter.preset === "yesterday"
        ? "Anteontem"
        : `${durationDays} dias anteriores`;
  const comparisonLabel = filter.preset === "custom"
    ? "Comparado à janela anterior equivalente"
    : filter.preset === "today"
      ? "Comparado a ontem"
      : filter.preset === "yesterday"
        ? "Comparado a anteontem"
        : `Comparado aos ${durationDays} dias anteriores`;

  return {
    startDate,
    endDate,
    previousStartDate,
    previousEndDate,
    durationDays,
    hasComparison: true,
    granularity: durationDays > 120 ? "month" : "day",
    currentLabel: summaryLabel,
    previousLabel,
    comparisonLabel,
    summaryLabel,
    isMax: false,
  };
}

function createChartBuckets(startDate: Date, endDate: Date, granularity: DashboardGranularity) {
  if (granularity === "month") {
    return eachMonthOfInterval({ start: startOfMonth(startDate), end: startOfMonth(endDate) }).map((date) => ({
      key: format(date, "yyyy-MM"),
      date: format(date, "MMM/yy", { locale: ptBR }),
      total: 0,
      orders: 0,
    }));
  }

  return eachDayOfInterval({ start: startDate, end: endDate }).map((date) => ({
    key: format(date, "yyyy-MM-dd"),
    date: format(date, "dd/MM"),
    total: 0,
    orders: 0,
  }));
}

export function useSuperDashboard(filter: SuperDashboardPeriodFilter = { preset: "30d" }) {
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
    queryKey: [
      "super-total-orders",
      filter.preset,
      filter.preset === "custom" ? normalizeStartDate(filter.startDate).toISOString() : null,
      filter.preset === "custom" ? normalizeEndDate(filter.endDate).toISOString() : null,
    ],
    queryFn: async () => {
      const earliestOrderPromise = filter.preset === "max"
        ? supabase
            .from("orders")
            .select("created_at")
            .neq("status", "cancelled")
            .order("created_at", { ascending: true })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null });

      const earliestOrderRes = await earliestOrderPromise;
      if (earliestOrderRes.error) throw earliestOrderRes.error;

      const resolvedPeriod = resolveDashboardPeriod(
        filter,
        earliestOrderRes.data?.created_at ? new Date(earliestOrderRes.data.created_at) : null,
      );

      const historyStart = resolvedPeriod.previousStartDate ?? resolvedPeriod.startDate;
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, created_at")
        .gte("created_at", historyStart.toISOString())
        .lte("created_at", resolvedPeriod.endDate.toISOString())
        .neq("status", "cancelled");
      if (error) throw error;

      let currentRevenue = 0;
      let currentCount = 0;
      let previousRevenue = 0;
      let previousCount = 0;
      const chartBuckets = createChartBuckets(resolvedPeriod.startDate, resolvedPeriod.endDate, resolvedPeriod.granularity);
      const chartMap = new Map(chartBuckets.map((bucket) => [bucket.key, bucket]));

      for (const order of data || []) {
        const createdAt = new Date(order.created_at);
        const amount = Number(order.total_amount);

        if (isWithinInterval(createdAt, { start: resolvedPeriod.startDate, end: resolvedPeriod.endDate })) {
          currentRevenue += amount;
          currentCount += 1;

          const chartKey = resolvedPeriod.granularity === "month"
            ? format(createdAt, "yyyy-MM")
            : format(createdAt, "yyyy-MM-dd");
          const bucket = chartMap.get(chartKey);
          if (bucket) {
            bucket.total += amount;
            bucket.orders += 1;
          }
        } else if (
          resolvedPeriod.previousStartDate &&
          resolvedPeriod.previousEndDate &&
          isWithinInterval(createdAt, { start: resolvedPeriod.previousStartDate, end: resolvedPeriod.previousEndDate })
        ) {
          previousRevenue += amount;
          previousCount += 1;
        }
      }

      const growthRate = !resolvedPeriod.hasComparison
        ? null
        : previousRevenue > 0
          ? ((currentRevenue - previousRevenue) / previousRevenue) * 100
          : currentRevenue > 0
            ? 100
            : 0;

      return {
        currentCount,
        currentRevenue,
        previousCount,
        previousRevenue,
        averageTicket: currentCount > 0 ? currentRevenue / currentCount : 0,
        growthRate,
        chartData: chartBuckets.map(({ key: _key, ...bucket }) => bucket),
        period: resolvedPeriod,
        hasOrderData: currentCount > 0,
      };
    },
  });

  return {
    totalRestaurants: totalRestaurants.data?.total ?? 0,
    activeRestaurants: totalRestaurants.data?.active ?? 0,
    ordersPeriod: totalOrders.data?.currentCount ?? 0,
    revenuePeriod: totalOrders.data?.currentRevenue ?? 0,
    previousPeriodRevenue: totalOrders.data?.previousRevenue ?? 0,
    previousPeriodOrders: totalOrders.data?.previousCount ?? 0,
    averageTicket: totalOrders.data?.averageTicket ?? 0,
    growthRate: totalOrders.data?.growthRate ?? null,
    chartData: totalOrders.data?.chartData ?? [],
    currentLabel: totalOrders.data?.period.currentLabel ?? "Últimos 30 dias",
    previousLabel: totalOrders.data?.period.previousLabel ?? "30 dias anteriores",
    comparisonLabel: totalOrders.data?.period.comparisonLabel ?? "Comparado ao período anterior",
    summaryLabel: totalOrders.data?.period.summaryLabel ?? "Últimos 30 dias",
    granularity: totalOrders.data?.period.granularity ?? "day",
    hasComparison: totalOrders.data?.period.hasComparison ?? true,
    isMaxPeriod: totalOrders.data?.period.isMax ?? false,
    hasOrderData: totalOrders.data?.hasOrderData ?? false,
    ordersToday: totalOrders.data?.currentCount ?? 0,
    revenueToday: totalOrders.data?.currentRevenue ?? 0,
    ordersMonth: totalOrders.data?.currentCount ?? 0,
    revenueMonth: totalOrders.data?.currentRevenue ?? 0,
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
