import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { format, eachDayOfInterval, parseISO, subDays, differenceInDays } from "date-fns";
import { isRevenueOrder } from "@/lib/order-revenue";

interface OrderItem {
  product_id?: string;
  name: string;
  quantity: number;
  price: number;
}

export interface DailySales {
  date: string;
  total: number;
  count: number;
}

export interface ProductRanking {
  name: string;
  quantity: number;
  revenue: number;
  revenueShare: number;
}

export interface OrderTypeBreakdown {
  type: string;
  label: string;
  count: number;
  total: number;
  percentage: number;
}

export interface PaymentBreakdown {
  method: string;
  label: string;
  count: number;
  total: number;
  percentage: number;
}

export interface HourlyData {
  label: string;
  count: number;
  total: number;
}

export interface WeekdayData {
  day: string;
  count: number;
  total: number;
  avgTicket: number;
}

const ORDER_TYPE_LABELS: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
  counter: "Balcão",
};

const PAYMENT_LABELS: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão de Crédito",
  debit_card: "Cartão de Débito",
  cash: "Dinheiro",
  other: "Outro",
};

const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const HOUR_RANGES = [
  { label: "6h-9h", min: 6, max: 9 },
  { label: "9h-12h", min: 9, max: 12 },
  { label: "12h-15h", min: 12, max: 15 },
  { label: "15h-18h", min: 15, max: 18 },
  { label: "18h-21h", min: 18, max: 21 },
  { label: "21h-00h", min: 21, max: 24 },
];

export function useReports(startDate: Date, endDate: Date, customPrevStart?: Date, customPrevEnd?: Date) {
  const { restaurant } = useRestaurant();

  const periodDays = differenceInDays(endDate, startDate) + 1;
  const prevStart = customPrevStart ?? subDays(startDate, periodDays);
  const prevEnd = customPrevEnd ?? subDays(startDate, 1);

  // Current period query
  const query = useQuery({
    queryKey: ["reports", restaurant?.id, startDate.toISOString(), endDate.toISOString()],
    queryFn: async () => {
      const startStr = format(startDate, "yyyy-MM-dd'T'00:00:00");
      const endStr = format(endDate, "yyyy-MM-dd'T'23:59:59");
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", startStr)
        .lte("created_at", endStr)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Previous period query for comparison
  const prevQuery = useQuery({
    queryKey: ["reports-prev", restaurant?.id, prevStart.toISOString(), prevEnd.toISOString()],
    queryFn: async () => {
      const startStr = format(prevStart, "yyyy-MM-dd'T'00:00:00");
      const endStr = format(prevEnd, "yyyy-MM-dd'T'23:59:59");
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, delivery_fee, status, order_type, payment_method, created_at")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", startStr)
        .lte("created_at", endStr);
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  const orders = query.data || [];
  const prevOrders = prevQuery.data || [];

  // Apenas pedidos com receita confirmada (online pago OU offline finalizado).
  // Pedidos aguardando pagamento, falhos, expirados, estornados ou cancelados
  // ficam fora dos KPIs financeiros — alinhado ao extrato real do gateway.
  const activeOrders = orders.filter(isRevenueOrder);
  const cancelledCount = orders.filter((o) => o.status === "cancelled").length;
  const cancelledRate = orders.length > 0 ? (cancelledCount / orders.length) * 100 : 0;

  // Previous period basics
  const prevActive = prevOrders.filter(isRevenueOrder);
  const prevRevenue = prevActive.reduce((s, o) => s + Number(o.total_amount), 0);
  const prevAvgTicket = prevActive.length > 0 ? prevRevenue / prevActive.length : 0;

  // Previous period order type breakdown
  const prevTypeMap = new Map<string, { count: number; total: number }>();
  prevActive.forEach((o) => {
    const entry = prevTypeMap.get(o.order_type) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    prevTypeMap.set(o.order_type, entry);
  });
  const prevOrderTypeBreakdown: OrderTypeBreakdown[] = Array.from(prevTypeMap.entries())
    .map(([type, v]) => ({
      type, label: ORDER_TYPE_LABELS[type] || type, count: v.count,
      total: Number(v.total.toFixed(2)),
      percentage: prevRevenue > 0 ? (v.total / prevRevenue) * 100 : 0,
    }));

  // Previous period payment breakdown
  const prevPayMap = new Map<string, { count: number; total: number }>();
  prevActive.forEach((o) => {
    const method = o.payment_method || "other";
    const entry = prevPayMap.get(method) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    prevPayMap.set(method, entry);
  });
  const prevPaymentBreakdown: PaymentBreakdown[] = Array.from(prevPayMap.entries())
    .map(([method, v]) => ({
      method, label: PAYMENT_LABELS[method] || method, count: v.count,
      total: Number(v.total.toFixed(2)),
      percentage: prevRevenue > 0 ? (v.total / prevRevenue) * 100 : 0,
    }));

  // Previous period hourly
  const prevHourlyBuckets = HOUR_RANGES.map((r) => ({ ...r, count: 0, total: 0 }));
  prevActive.forEach((o) => {
    const hour = new Date(o.created_at as string).getHours();
    const bucket = prevHourlyBuckets.find((b) => hour >= b.min && hour < b.max);
    if (bucket) { bucket.count += 1; bucket.total += Number(o.total_amount); }
  });
  const prevHourlyData: HourlyData[] = prevHourlyBuckets.map((b) => ({
    label: b.label, count: b.count, total: Number(b.total.toFixed(2)),
  }));

  // Previous period weekday
  const prevWeekdayBuckets = WEEKDAY_LABELS.map(() => ({ count: 0, total: 0 }));
  prevActive.forEach((o) => {
    const dow = new Date(o.created_at as string).getDay();
    prevWeekdayBuckets[dow].count += 1;
    prevWeekdayBuckets[dow].total += Number(o.total_amount);
  });
  const prevWeekdayData: WeekdayData[] = WEEKDAY_LABELS.map((day, i) => ({
    day, count: prevWeekdayBuckets[i].count,
    total: Number(prevWeekdayBuckets[i].total.toFixed(2)),
    avgTicket: prevWeekdayBuckets[i].count > 0 ? Number((prevWeekdayBuckets[i].total / prevWeekdayBuckets[i].count).toFixed(2)) : 0,
  }));

  // Summary
  const totalRevenue = activeOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
  const totalOrders = activeOrders.length;
  const avgTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  // Net revenue (minus delivery fees)
  const totalDeliveryFees = activeOrders.reduce((s, o) => s + Number(o.delivery_fee || 0), 0);
  const netRevenue = totalRevenue - totalDeliveryFees;

  // Conversion rate
  const conversionRate = orders.length > 0 ? (totalOrders / orders.length) * 100 : 0;

  // Orders per day
  const ordersPerDay = periodDays > 0 ? totalOrders / periodDays : 0;

  // Comparison deltas
  const revenueDelta = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : null;
  const ticketDelta = prevAvgTicket > 0 ? ((avgTicket - prevAvgTicket) / prevAvgTicket) * 100 : null;
  const prevOrderCount = prevActive.length;
  const ordersDelta = prevOrderCount > 0 ? ((totalOrders - prevOrderCount) / prevOrderCount) * 100 : null;

  // Daily sales
  const dailyMap = new Map<string, { total: number; count: number }>();
  const days = eachDayOfInterval({ start: startDate, end: endDate });
  days.forEach((d) => dailyMap.set(format(d, "yyyy-MM-dd"), { total: 0, count: 0 }));
  activeOrders.forEach((o) => {
    const day = format(parseISO(o.created_at), "yyyy-MM-dd");
    const entry = dailyMap.get(day) || { total: 0, count: 0 };
    entry.total += Number(o.total_amount);
    entry.count += 1;
    dailyMap.set(day, entry);
  });
  const dailySales: DailySales[] = Array.from(dailyMap.entries()).map(([date, v]) => ({
    date: format(parseISO(date), "dd/MM"),
    total: Number(v.total.toFixed(2)),
    count: v.count,
  }));

  // Order type breakdown
  const typeMap = new Map<string, { count: number; total: number }>();
  activeOrders.forEach((o) => {
    const entry = typeMap.get(o.order_type) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    typeMap.set(o.order_type, entry);
  });
  const orderTypeBreakdown: OrderTypeBreakdown[] = Array.from(typeMap.entries())
    .map(([type, v]) => ({
      type,
      label: ORDER_TYPE_LABELS[type] || type,
      count: v.count,
      total: Number(v.total.toFixed(2)),
      percentage: totalRevenue > 0 ? (v.total / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // Best channel
  const bestChannel = orderTypeBreakdown.length > 0 ? orderTypeBreakdown[0] : null;

  // Payment breakdown
  const payMap = new Map<string, { count: number; total: number }>();
  activeOrders.forEach((o) => {
    const method = o.payment_method || "other";
    const entry = payMap.get(method) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    payMap.set(method, entry);
  });
  const paymentBreakdown: PaymentBreakdown[] = Array.from(payMap.entries())
    .map(([method, v]) => ({
      method,
      label: PAYMENT_LABELS[method] || method,
      count: v.count,
      total: Number(v.total.toFixed(2)),
      percentage: totalRevenue > 0 ? (v.total / totalRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  // Product ranking (top 10 + bottom 5)
  const prodMap = new Map<string, { quantity: number; revenue: number }>();
  activeOrders.forEach((o) => {
    const items = (o.items as unknown as OrderItem[]) || [];
    items.forEach((item) => {
      const name = item.name || "Sem nome";
      const entry = prodMap.get(name) || { quantity: 0, revenue: 0 };
      entry.quantity += item.quantity || 1;
      entry.revenue += (item.price || 0) * (item.quantity || 1);
      prodMap.set(name, entry);
    });
  });
  const totalProductRevenue = Array.from(prodMap.values()).reduce((s, v) => s + v.revenue, 0);
  const allProducts = Array.from(prodMap.entries())
    .map(([name, v]) => ({
      name,
      quantity: v.quantity,
      revenue: Number(v.revenue.toFixed(2)),
      revenueShare: totalProductRevenue > 0 ? (v.revenue / totalProductRevenue) * 100 : 0,
    }))
    .sort((a, b) => b.quantity - a.quantity);

  const productRanking: ProductRanking[] = allProducts.slice(0, 10);
  const leastSold: ProductRanking[] = allProducts.length > 5
    ? allProducts.slice(-5).reverse()
    : [];

  // Hourly analysis
  const hourlyBuckets = HOUR_RANGES.map((r) => ({ ...r, count: 0, total: 0 }));
  activeOrders.forEach((o) => {
    const hour = parseISO(o.created_at).getHours();
    const bucket = hourlyBuckets.find((b) => hour >= b.min && hour < b.max);
    if (bucket) {
      bucket.count += 1;
      bucket.total += Number(o.total_amount);
    }
  });
  const hourlyData: HourlyData[] = hourlyBuckets.map((b) => ({
    label: b.label,
    count: b.count,
    total: Number(b.total.toFixed(2)),
  }));
  const peakHour = hourlyData.reduce((best, h) => (h.count > best.count ? h : best), hourlyData[0]);

  // Weekday analysis
  const weekdayBuckets = WEEKDAY_LABELS.map(() => ({ count: 0, total: 0 }));
  activeOrders.forEach((o) => {
    const dow = parseISO(o.created_at).getDay();
    weekdayBuckets[dow].count += 1;
    weekdayBuckets[dow].total += Number(o.total_amount);
  });
  const weekdayData: WeekdayData[] = WEEKDAY_LABELS.map((day, i) => ({
    day,
    count: weekdayBuckets[i].count,
    total: Number(weekdayBuckets[i].total.toFixed(2)),
    avgTicket: weekdayBuckets[i].count > 0
      ? Number((weekdayBuckets[i].total / weekdayBuckets[i].count).toFixed(2))
      : 0,
  }));
  const bestWeekday = weekdayData.reduce((best, w) => (w.total > best.total ? w : best), weekdayData[0]);

  // Insights
  const insights: string[] = [];
  if (bestWeekday && bestWeekday.total > 0) {
    insights.push(`Melhor dia: ${bestWeekday.day} com R$ ${bestWeekday.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`);
  }
  if (bestChannel && bestChannel.total > 0) {
    insights.push(`${bestChannel.label} representa ${bestChannel.percentage.toFixed(0)}% do faturamento`);
  }
  if (peakHour && peakHour.count > 0) {
    insights.push(`Horário de pico: ${peakHour.label} com ${peakHour.count} pedidos`);
  }
  if (ticketDelta !== null) {
    const dir = ticketDelta >= 0 ? "subiu" : "caiu";
    insights.push(`Ticket médio ${dir} ${Math.abs(ticketDelta).toFixed(1)}% vs período anterior`);
  }

  return {
    isLoading: query.isLoading,
    totalRevenue,
    totalOrders,
    avgTicket,
    cancelledCount,
    cancelledRate,
    netRevenue,
    totalDeliveryFees,
    conversionRate,
    ordersPerDay,
    revenueDelta,
    ticketDelta,
    ordersDelta,
    dailySales,
    orderTypeBreakdown,
    paymentBreakdown,
    productRanking,
    leastSold,
    hourlyData,
    weekdayData,
    bestChannel,
    bestWeekday,
    peakHour,
    insights,
    // Previous period data for comparisons
    prevRevenue,
    prevOrderCount: prevActive.length,
    prevAvgTicket,
    prevOrderTypeBreakdown,
    prevPaymentBreakdown,
    prevHourlyData,
    prevWeekdayData,
  };
}
