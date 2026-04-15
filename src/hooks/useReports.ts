import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { format, eachDayOfInterval, parseISO } from "date-fns";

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
}

export interface OrderTypeBreakdown {
  type: string;
  label: string;
  count: number;
  total: number;
}

export interface PaymentBreakdown {
  method: string;
  label: string;
  count: number;
  total: number;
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

export function useReports(startDate: Date, endDate: Date) {
  const { restaurant } = useRestaurant();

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

  const orders = query.data || [];

  // Separate cancelled
  const activeOrders = orders.filter((o) => o.status !== "cancelled");
  const cancelledCount = orders.filter((o) => o.status === "cancelled").length;

  // Summary
  const totalRevenue = activeOrders.reduce((sum, o) => sum + Number(o.total_amount), 0);
  const totalOrders = activeOrders.length;
  const avgTicket = totalOrders > 0 ? totalRevenue / totalOrders : 0;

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
  const orderTypeBreakdown: OrderTypeBreakdown[] = Array.from(typeMap.entries()).map(([type, v]) => ({
    type,
    label: ORDER_TYPE_LABELS[type] || type,
    count: v.count,
    total: Number(v.total.toFixed(2)),
  }));

  // Payment breakdown
  const payMap = new Map<string, { count: number; total: number }>();
  activeOrders.forEach((o) => {
    const method = o.payment_method || "other";
    const entry = payMap.get(method) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    payMap.set(method, entry);
  });
  const paymentBreakdown: PaymentBreakdown[] = Array.from(payMap.entries()).map(([method, v]) => ({
    method,
    label: PAYMENT_LABELS[method] || method,
    count: v.count,
    total: Number(v.total.toFixed(2)),
  }));

  // Product ranking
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
  const productRanking: ProductRanking[] = Array.from(prodMap.entries())
    .map(([name, v]) => ({ name, quantity: v.quantity, revenue: Number(v.revenue.toFixed(2)) }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 10);

  return {
    isLoading: query.isLoading,
    totalRevenue,
    totalOrders,
    avgTicket,
    cancelledCount,
    dailySales,
    orderTypeBreakdown,
    paymentBreakdown,
    productRanking,
  };
}
