import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useMemo, useEffect, useRef } from "react";

export interface CRMCustomer {
  phone: string;
  name: string;
  totalOrders: number;
  totalSpent: number;
  avgTicket: number;
  firstOrder: string;
  lastOrder: string;
  status: "new" | "active" | "inactive";
  orderTypes: string[];
  favoriteProducts: { name: string; count: number }[];
  birthdate?: string | null;
}

export interface CustomerBehavior {
  preferredDay: string;
  preferredHour: string;
  preferredChannel: string;
  avgIntervalDays: number;
  daysSinceLastOrder: number;
  lastProduct: string;
  preferredPayment: string;
}

export type CustomerSegment = "all" | "new" | "active" | "inactive" | "vip" | "frequent";

const dayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const channelLabels: Record<string, string> = { delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa", counter: "Balcão" };
const paymentLabels: Record<string, string> = { pix: "Pix", credit_card: "Cartão Crédito", debit_card: "Cartão Débito", cash: "Dinheiro", other: "Outro" };

export function useCRM() {
  const { user } = useAuth();
  const { restaurant } = useRestaurant();
  const rid = restaurant?.id;
  const queryClient = useQueryClient();

  const ordersQuery = useQuery({
    queryKey: ["crm-orders", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("customer_phone, customer_name, customer_birthdate, total_amount, created_at, order_type, status, items, payment_method, payment_status")
        .eq("restaurant_id", rid!)
        .not("customer_phone", "is", null)
        .in("status", ["confirmed", "preparing", "ready", "out_for_delivery", "delivered"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      // Aplicar filtro de receita real client-side (compatível com legado).
      // Pedidos online não pagos / estornados não devem inflar métricas do CRM.
      const { isRevenueOrder } = await import("@/lib/order-revenue");
      return (data || []).filter(isRevenueOrder);
    },
    staleTime: 1000 * 60 * 2,
  });

  const reviewsQuery = useQuery({
    queryKey: ["crm-reviews", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reviews")
        .select("customer_phone, rating, comment, created_at, order_id")
        .eq("restaurant_id", rid!);
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 5,
  });

  const loyaltyQuery = useQuery({
    queryKey: ["crm-loyalty", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loyalty_progress")
        .select("customer_phone, orders_count, last_reward_at")
        .eq("restaurant_id", rid!);
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 5,
  });

  const campaignsQuery = useQuery({
    queryKey: ["crm-campaigns", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_campaigns")
        .select("*")
        .eq("restaurant_id", rid!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 2,
  });

  const campaignLogsQuery = useQuery({
    queryKey: ["crm-campaign-logs", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_campaign_logs")
        .select("*, customer_campaigns!inner(name, restaurant_id)")
        .eq("customer_campaigns.restaurant_id", rid!);
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 5,
  });

  const customerNotesQuery = useQuery({
    queryKey: ["crm-customer-notes", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_notes")
        .select("*")
        .eq("restaurant_id", rid!);
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 2,
  });

  const couponsQuery = useQuery({
    queryKey: ["crm-coupons", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("coupons")
        .select("*")
        .eq("restaurant_id", rid!)
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 2,
  });

  const automationsQuery = useQuery({
    queryKey: ["crm-automations", rid],
    enabled: !!rid && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("campaign_automations")
        .select("*")
        .eq("restaurant_id", rid!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 60 * 2,
  });

  // Auto-seed default automations (post_order + status_update) if missing
  const seededRef = useRef(false);
  useEffect(() => {
    if (!rid || !user || seededRef.current || !automationsQuery.data) return;
    const existing = automationsQuery.data;
    const hasPostOrder = existing.some((a: any) => a.trigger_type === "post_order" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasStatusUpdate = existing.some((a: any) => a.trigger_type === "status_update" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasPickupReminder = existing.some((a: any) => a.trigger_type === "pickup_reminder" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasReviewRequest = existing.some((a: any) => a.trigger_type === "review_request" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasBirthday = existing.some((a: any) => a.trigger_type === "birthday" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasPixPendingReminder = existing.some((a: any) => a.trigger_type === "pix_pending_reminder" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasPaymentLinkRecovery = existing.some((a: any) => a.trigger_type === "payment_link_recovery" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);
    const hasPaymentFailedRecovery = existing.some((a: any) => a.trigger_type === "payment_failed_recovery" && a.trigger_config && typeof a.trigger_config === "object" && (a.trigger_config as any).is_default);

    if (hasPostOrder && hasStatusUpdate && hasPickupReminder && hasReviewRequest && hasBirthday && hasPixPendingReminder && hasPaymentLinkRecovery && hasPaymentFailedRecovery) return;
    seededRef.current = true;

    const toInsert: any[] = [];
    if (!hasPostOrder) {
      toInsert.push({
        restaurant_id: rid,
        name: "Confirmação de Pedido",
        trigger_type: "post_order",
        trigger_config: { is_default: true },
        message_template: "Olá {nome}! ✅ Seu pedido #{numero_pedido} foi recebido!\n\n📋 *Itens:*\n{itens_pedido}\n\n💰 *Total:* {valor_total}\n{endereco_entrega}\n\n📍 {link_localizacao}\n\n🔗 Acompanhe: {link_rastreamento}",
        is_active: true,
      });
    }
    if (!hasStatusUpdate) {
      toInsert.push({
        restaurant_id: rid,
        name: "Atualização de Status",
        trigger_type: "status_update",
        trigger_config: { is_default: true },
        message_template: "Olá {nome}! 📦 Seu pedido #{numero_pedido} está agora: {status_pedido}",
        is_active: true,
      });
    }
    if (!hasPickupReminder) {
      toInsert.push({
        restaurant_id: rid,
        name: "Lembrete de Retirada",
        trigger_type: "pickup_reminder",
        trigger_config: { is_default: true, minutes: 10 },
        message_template:
          "Oi {nome}! 👋 Seu pedido *#{numero_pedido}* já está *prontinho* na {nome_restaurante} esperando você. 🛍️\n\n" +
          "Quando puder vir buscar, é só chegar — está quentinho! 🔥",
        is_active: true,
      });
    }
    if (!hasReviewRequest) {
      toInsert.push({
        restaurant_id: rid,
        name: "Pedir Avaliação",
        trigger_type: "review_request",
        trigger_config: { is_default: true, hours: 1 },
        message_template:
          "Oi {nome}! 🍽️ Esperamos que você tenha curtido seu pedido na {nome_restaurante}.\n\n" +
          "Se puder, deixe sua avaliação aqui — leva só 10 segundos e nos ajuda muito a melhorar:\n" +
          "{link_rastreamento}\n\n" +
          "Obrigado pela preferência! 💚",
        is_active: true,
      });
    }
    if (!hasBirthday) {
      toInsert.push({
        restaurant_id: rid,
        name: "Aniversário do Cliente",
        trigger_type: "birthday",
        trigger_config: { is_default: true, window_days: 0 },
        message_template:
          "Olá {nome}! 🎂🎉 Hoje é seu dia e a {nome_restaurante} quer comemorar com você!\n\n" +
          "Preparamos um mimo especial — aproveite e peça aquilo que você mais gosta. 💚",
        is_active: true,
      });
    }
    if (!hasPixPendingReminder) {
      toInsert.push({
        restaurant_id: rid,
        name: "Lembrete de PIX pendente",
        trigger_type: "pix_pending_reminder",
        trigger_config: { is_default: true, minutes: 5 },
        message_template:
          "Oi {nome}! 👋 Vimos que o PIX do seu pedido *#{numero_pedido}* na {nome_restaurante} ainda está aguardando pagamento.\n\n" +
          "Logo abaixo segue o *código PIX copia-e-cola* para você finalizar. 👇\n\n" +
          "💰 Valor: {valor_total}",
        is_active: true,
      });
    }
    if (!hasPaymentLinkRecovery) {
      toInsert.push({
        restaurant_id: rid,
        name: "Recuperação de carrinho com link",
        trigger_type: "payment_link_recovery",
        trigger_config: { is_default: true, minutes: 30 },
        message_template:
          "Oi {nome}! 🛒 Você começou um pedido na {nome_restaurante} mas não chegou a finalizar.\n\n" +
          "👉 Continue de onde parou e finalize em segundos:\n{link_pagamento}\n\n" +
          "Estamos prontos para preparar! 🍔",
        is_active: true,
      });
    }
    if (!hasPaymentFailedRecovery) {
      toInsert.push({
        restaurant_id: rid,
        name: "Pagamento recusado — recuperação",
        trigger_type: "payment_failed_recovery",
        trigger_config: { is_default: true },
        message_template:
          "Olá {nome}. Não conseguimos aprovar o pagamento do pedido *#{numero_pedido}* na {nome_restaurante}.\n\n" +
          "Mas calma, é rápido resolver! 👇\n\n" +
          "👉 Você pode:\n• Tentar outro cartão\n• Pagar via PIX (aprovação imediata)\n• Pagar na entrega/retirada\n\n" +
          "🔁 Refaça o pagamento aqui: {link_pagamento}",
        is_active: true,
      });
    }

    if (toInsert.length > 0) {
      supabase.from("campaign_automations").insert(toInsert).then(() => {
        queryClient.invalidateQueries({ queryKey: ["crm-automations"] });
      });
    }
  }, [rid, user, automationsQuery.data, queryClient]);

  const upsertNotesMutation = useMutation({
    mutationFn: async (payload: { phone: string; tags: string[]; notes: string }) => {
      const { error } = await supabase
        .from("customer_notes")
        .upsert({
          restaurant_id: rid!,
          customer_phone: payload.phone,
          tags: payload.tags,
          notes: payload.notes,
        }, { onConflict: "restaurant_id,customer_phone" });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["crm-customer-notes", rid] });
    },
  });

  const customers = useMemo<CRMCustomer[]>(() => {
    if (!ordersQuery.data) return [];
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const map = new Map<string, { name: string; orders: typeof ordersQuery.data }>();

    for (const o of ordersQuery.data) {
      if (!o.customer_phone) continue;
      const phone = o.customer_phone;
      if (!map.has(phone)) {
        map.set(phone, { name: o.customer_name || "Sem nome", orders: [] });
      }
      map.get(phone)!.orders.push(o);
    }

    return Array.from(map.entries()).map(([phone, { name, orders }]) => {
      const totalSpent = orders.reduce((s, o) => s + (o.total_amount || 0), 0);
      const sorted = [...orders].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      const lastOrder = sorted[0]?.created_at || "";
      const firstOrder = sorted[sorted.length - 1]?.created_at || "";
      const lastDate = new Date(lastOrder);

      // Status conceitual exibido no perfil do cliente:
      // - "new": cliente que fez apenas 1 pedido (independente de quando)
      // - "active": comprou nos últimos 30 dias (recorrente)
      // - "inactive": sem pedido há mais de 30 dias
      // OBS: "novo" e "ativo" NÃO são mutuamente exclusivos para fins de
      // segmentação. Ver `filterBySegment` abaixo: o segmento "Ativos" inclui
      // todos os clientes com pedido recente, sejam novos ou recorrentes.
      let status: CRMCustomer["status"];
      if (orders.length === 1) status = "new";
      else if (lastDate >= thirtyDaysAgo) status = "active";
      else status = "inactive";

      const prodCount = new Map<string, number>();
      for (const o of orders) {
        const items = o.items as any[];
        if (Array.isArray(items)) {
          for (const item of items) {
            const n = item.name || item.product_name || "Desconhecido";
            prodCount.set(n, (prodCount.get(n) || 0) + (item.quantity || 1));
          }
        }
      }
      const favoriteProducts = Array.from(prodCount.entries())
        .map(([n, count]) => ({ name: n, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

      return {
        phone, name, totalOrders: orders.length, totalSpent,
        avgTicket: totalSpent / orders.length, firstOrder, lastOrder,
        status, orderTypes: [...new Set(orders.map(o => o.order_type))],
        favoriteProducts,
        birthdate: orders.find((o: any) => o.customer_birthdate)?.customer_birthdate || null,
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent);
  }, [ordersQuery.data]);

  // Predicado de "ativo" baseado em recência (últimos 30 dias). Usado tanto
  // pelo filtro quanto pelo contador para que ambos fiquem em sincronia.
  const isActive = (c: CRMCustomer) => {
    if (!c.lastOrder) return false;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return new Date(c.lastOrder) >= thirtyDaysAgo;
  };

  const segments = useMemo(() => {
    const total = customers.length;
    if (total === 0) return { all: 0, new: 0, active: 0, inactive: 0, vip: 0, frequent: 0 };
    const vipThreshold = Math.max(1, Math.floor(total * 0.1));
    const sortedBySpent = [...customers].sort((a, b) => b.totalSpent - a.totalSpent);
    const vipPhones = new Set(sortedBySpent.slice(0, vipThreshold).map(c => c.phone));
    return {
      all: total,
      new: customers.filter(c => c.status === "new").length,
      // "Ativos" = todos com pedido nos últimos 30 dias (inclui novos recentes).
      active: customers.filter(isActive).length,
      inactive: customers.filter(c => !isActive(c)).length,
      vip: vipPhones.size,
      frequent: customers.filter(c => c.totalOrders >= 5).length,
    };
  }, [customers]);

  const filterBySegment = (segment: CustomerSegment): CRMCustomer[] => {
    if (segment === "all") return customers;
    if (segment === "new") return customers.filter(c => c.status === "new");
    // "Ativos" = comprou nos últimos 30 dias (independente de novo/recorrente).
    if (segment === "active") return customers.filter(isActive);
    if (segment === "inactive") return customers.filter(c => !isActive(c));
    if (segment === "frequent") return customers.filter(c => c.totalOrders >= 5);
    if (segment === "vip") {
      const n = Math.max(1, Math.floor(customers.length * 0.1));
      return [...customers].sort((a, b) => b.totalSpent - a.totalSpent).slice(0, n);
    }
    return customers;
  };

  const getCustomerReviews = (phone: string) =>
    (reviewsQuery.data || []).filter(r => r.customer_phone === phone);

  const getCustomerLoyalty = (phone: string) =>
    (loyaltyQuery.data || []).find(l => l.customer_phone === phone) || null;

  const getCustomerOrders = (phone: string) =>
    (ordersQuery.data || []).filter(o => o.customer_phone === phone);

  const getCustomerCampaignLogs = (phone: string) =>
    (campaignLogsQuery.data || []).filter((l: any) => l.customer_phone === phone);

  const getCustomerNotes = (phone: string) =>
    (customerNotesQuery.data || []).find((n: any) => n.customer_phone === phone) || null;

  const getCustomerBehavior = (phone: string): CustomerBehavior => {
    const orders = getCustomerOrders(phone);
    const now = new Date();

    // Preferred day
    const dayCounts = new Array(7).fill(0);
    for (const o of orders) dayCounts[new Date(o.created_at).getDay()]++;
    const preferredDayIdx = dayCounts.indexOf(Math.max(...dayCounts));
    const preferredDay = dayNames[preferredDayIdx] || "—";

    // Preferred hour range
    const hourCounts = new Array(24).fill(0);
    for (const o of orders) hourCounts[new Date(o.created_at).getHours()]++;
    const peakHour = hourCounts.indexOf(Math.max(...hourCounts));
    const preferredHour = `${peakHour}h-${peakHour + 2}h`;

    // Preferred channel
    const chCounts = new Map<string, number>();
    for (const o of orders) chCounts.set(o.order_type, (chCounts.get(o.order_type) || 0) + 1);
    let topChannel = "delivery";
    let topChCount = 0;
    chCounts.forEach((c, k) => { if (c > topChCount) { topChannel = k; topChCount = c; } });
    const preferredChannel = channelLabels[topChannel] || topChannel;

    // Avg interval
    const sorted = [...orders].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    const intervals: number[] = [];
    for (let i = 1; i < sorted.length; i++) {
      intervals.push((new Date(sorted[i].created_at).getTime() - new Date(sorted[i - 1].created_at).getTime()) / (1000 * 60 * 60 * 24));
    }
    const avgIntervalDays = intervals.length > 0 ? Math.round(intervals.reduce((a, b) => a + b, 0) / intervals.length) : 0;

    // Days since last order
    const lastDate = sorted.length > 0 ? new Date(sorted[sorted.length - 1].created_at) : now;
    const daysSinceLastOrder = Math.round((now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24));

    // Last product
    const lastOrderItems = sorted.length > 0 ? (sorted[sorted.length - 1].items as any[]) : [];
    const lastProduct = Array.isArray(lastOrderItems) && lastOrderItems.length > 0
      ? (lastOrderItems[0].name || lastOrderItems[0].product_name || "—")
      : "—";

    // Preferred payment
    const pmCounts = new Map<string, number>();
    for (const o of orders) if (o.payment_method) pmCounts.set(o.payment_method, (pmCounts.get(o.payment_method) || 0) + 1);
    let topPm = "—";
    let topPmCount = 0;
    pmCounts.forEach((c, k) => { if (c > topPmCount) { topPm = k; topPmCount = c; } });
    const preferredPayment = paymentLabels[topPm] || topPm;

    return { preferredDay, preferredHour, preferredChannel, avgIntervalDays, daysSinceLastOrder, lastProduct, preferredPayment };
  };

  const evaluateAutomation = (automation: any): CRMCustomer[] => {
    if (!automation.is_active) return [];
    const config = automation.trigger_config || {};
    const sentPhones = new Set(
      (campaignLogsQuery.data || [])
        .filter((l: any) => {
          // Check if this log belongs to a campaign created by this automation
          const campaign = (campaignsQuery.data || []).find((c: any) => c.id === l.campaign_id);
          return campaign?.target_segment && typeof campaign.target_segment === 'object' && !Array.isArray(campaign.target_segment) && (campaign.target_segment as any).automation_id === automation.id;
        })
        .map((l: any) => l.customer_phone)
    );

    const now = new Date();

    return customers.filter(c => {
      if (sentPhones.has(c.phone)) return false;

      switch (automation.trigger_type) {
        case "post_first_order":
          return c.totalOrders === 1;

        case "inactive_days": {
          const days = config.days || 30;
          if (!c.lastOrder) return false;
          const diff = (now.getTime() - new Date(c.lastOrder).getTime()) / (1000 * 60 * 60 * 24);
          return diff >= days;
        }

        case "frequency_drop": {
          const multiplier = config.multiplier || 2;
          const behavior = getCustomerBehavior(c.phone);
          if (behavior.avgIntervalDays <= 0 || c.totalOrders < 3) return false;
          return behavior.daysSinceLastOrder > behavior.avgIntervalDays * multiplier;
        }

        case "anniversary": {
          const months = config.months || 12;
          if (!c.firstOrder) return false;
          const firstDate = new Date(c.firstOrder);
          const diffMonths = (now.getFullYear() - firstDate.getFullYear()) * 12 + (now.getMonth() - firstDate.getMonth());
          return diffMonths >= months;
        }

        case "vip_inactive": {
          const days = config.days || 15;
          const n = Math.max(1, Math.floor(customers.length * 0.1));
          const vipPhones = new Set([...customers].sort((a, b) => b.totalSpent - a.totalSpent).slice(0, n).map(v => v.phone));
          if (!vipPhones.has(c.phone)) return false;
          if (!c.lastOrder) return false;
          const diff = (now.getTime() - new Date(c.lastOrder).getTime()) / (1000 * 60 * 60 * 24);
          return diff >= days;
        }

        case "post_order":
          // Always eligible for recent orders (last 24h)
          if (!c.lastOrder) return false;
          const hoursSince = (now.getTime() - new Date(c.lastOrder).getTime()) / (1000 * 60 * 60);
          return hoursSince <= 24;

        case "status_update":
          // Informational — show all active customers
          return c.status === "active";

        case "pickup_reminder": {
          // Cliente com pedido de retirada que ficou pronto há X minutos e ainda não foi buscado.
          // Aproximação client-side: olha o último pedido do cliente, valida tipo retirada
          // e tempo desde a criação (proxy para "pronto há X min" — exato é resolvido no Orders.tsx ao mudar status).
          const minutes = config.minutes || 10;
          const orders = getCustomerOrders(c.phone);
          const lastPickup = orders
            .filter((o: any) => o.order_type === "pickup" && (o.status === "ready" || o.status === "preparing"))
            .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
          if (!lastPickup) return false;
          const minSince = (now.getTime() - new Date(lastPickup.created_at).getTime()) / (1000 * 60);
          return lastPickup.status === "ready" && minSince >= minutes;
        }

        case "review_request": {
          // Pedidos entregues há X horas (default 1h) — solicita avaliação.
          const hours = config.hours || 1;
          const orders = getCustomerOrders(c.phone);
          const lastDelivered = orders
            .filter((o: any) => o.status === "delivered")
            .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
          if (!lastDelivered) return false;
          const hoursSinceDelivered = (now.getTime() - new Date(lastDelivered.created_at).getTime()) / (1000 * 60 * 60);
          return hoursSinceDelivered >= hours && hoursSinceDelivered <= hours + 24; // janela de elegibilidade
        }

        case "birthday": {
          // Cliente faz aniversário hoje (ou nos próximos N dias, se configurado).
          if (!c.birthdate) return false;
          const windowDays = config.window_days || 0;
          const bd = new Date(c.birthdate);
          if (isNaN(bd.getTime())) return false;
          // Compara apenas dia/mês — ignora ano.
          const todayMD = now.getMonth() * 100 + now.getDate();
          const bdMD = bd.getMonth() * 100 + bd.getDate();
          if (windowDays <= 0) return todayMD === bdMD;
          // Janela: compara distância em dias dentro do ano corrente
          const thisYearBd = new Date(now.getFullYear(), bd.getMonth(), bd.getDate());
          const diffDays = Math.round((thisYearBd.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          return diffDays >= 0 && diffDays <= windowDays;
        }

        case "pix_pending_reminder": {
          // Mostrado apenas como informativo no painel — execução real é via cron.
          // Considera elegíveis clientes com último pedido aguardando PIX.
          const orders = getCustomerOrders(c.phone);
          const lastPix = orders
            .filter((o: any) => o.payment_status === "awaiting_payment" && o.payment_method === "pix")
            .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
          return !!lastPix;
        }

        case "payment_link_recovery":
          // Execução é via cron olhando `abandoned_carts`. Não mostramos pré-visualização aqui.
          return false;

        case "payment_failed_recovery": {
          // Mostrado como informativo: clientes com último pedido com pagamento falho.
          const orders = getCustomerOrders(c.phone);
          const lastFailed = orders
            .filter((o: any) => o.payment_status === "failed" || o.payment_status === "expired")
            .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];
          return !!lastFailed;
        }

        default:
          return false;
      }
    });
  };

  const replaceVariables = (
    template: string,
    customer: CRMCustomer,
    orderContext?: {
      orderNumber?: number;
      status?: string;
      slug?: string;
      items?: any[];
      totalAmount?: number;
      address?: string;
      locationLink?: string;
      // Quando passado, ativa as variáveis {cupom_codigo} e {cupom_desconto}
      coupon?: { code: string; discount_type: string; discount_value: number } | null;
    },
  ): string => {
    const behavior = getCustomerBehavior(customer.phone);
    const formatCurrency = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

    const statusLabels: Record<string, string> = {
      pending: "Pendente", confirmed: "Confirmado", preparing: "Preparando",
      ready: "Pronto", delivered: "Entregue", cancelled: "Cancelado",
    };
    const trackingLink = orderContext?.slug ? `${window.location.origin}/menu/${orderContext.slug}/pedidos` : "";
    const itemsText = orderContext?.items?.map((item: any) => `• ${item.quantity}x ${item.name} — ${formatCurrency(item.price * item.quantity)}`).join("\n") || "";

    const paymentLink = orderContext?.slug
      ? `${window.location.origin}/menu/${orderContext.slug}`
      : "";

    const coupon = orderContext?.coupon ?? null;
    const couponCode = coupon?.code ?? "";
    const couponDiscount = coupon
      ? coupon.discount_type === "percentage"
        ? `${coupon.discount_value}%`
        : formatCurrency(coupon.discount_value)
      : "";

    return template
      .replace(/\{nome\}/g, customer.name)
      .replace(/\{ultimo_produto\}/g, behavior.lastProduct)
      .replace(/\{dias_ausente\}/g, String(behavior.daysSinceLastOrder))
      .replace(/\{ticket_medio\}/g, formatCurrency(customer.avgTicket))
      .replace(/\{total_pedidos\}/g, String(customer.totalOrders))
      .replace(/\{dia_preferido\}/g, behavior.preferredDay)
      .replace(/\{numero_pedido\}/g, orderContext?.orderNumber ? String(orderContext.orderNumber) : "")
      .replace(/\{status_pedido\}/g, orderContext?.status ? (statusLabels[orderContext.status] || orderContext.status) : "")
      .replace(/\{link_rastreamento\}/g, trackingLink)
      .replace(/\{link_pagamento\}/g, paymentLink)
      .replace(/\{itens_pedido\}/g, itemsText)
      .replace(/\{valor_total\}/g, orderContext?.totalAmount ? formatCurrency(orderContext.totalAmount) : "")
      .replace(/\{endereco_entrega\}/g, orderContext?.address || "")
      .replace(/\{link_localizacao\}/g, orderContext?.locationLink || "")
      .replace(/\{cupom_codigo\}/g, couponCode)
      .replace(/\{cupom_desconto\}/g, couponDiscount);
  };

  // Recurrence diagnostics
  const recurrenceStats = useMemo(() => {
    if (customers.length === 0) return null;
    const returning = customers.filter(c => c.totalOrders > 1);
    const avgDaysBetween: number[] = [];
    for (const c of returning) {
      const orders = getCustomerOrders(c.phone).sort((a, b) =>
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      for (let i = 1; i < orders.length; i++) {
        const diff = (new Date(orders[i].created_at).getTime() - new Date(orders[i - 1].created_at).getTime()) / (1000 * 60 * 60 * 24);
        avgDaysBetween.push(diff);
      }
    }
    const avgInterval = avgDaysBetween.length > 0
      ? avgDaysBetween.reduce((a, b) => a + b, 0) / avgDaysBetween.length
      : 0;

    const total = customers.length;
    const with2 = customers.filter(c => c.totalOrders >= 2).length;
    const with3 = customers.filter(c => c.totalOrders >= 3).length;
    const with5 = customers.filter(c => c.totalOrders >= 5).length;
    const with10 = customers.filter(c => c.totalOrders >= 10).length;

    const inactives = customers.filter(c => c.status === "inactive");
    const lostRevenue = inactives.reduce((s, c) => s + c.avgTicket, 0);

    return {
      avgInterval: Math.round(avgInterval),
      funnel: [
        { label: "1º pedido", count: total, pct: 100 },
        { label: "2º pedido", count: with2, pct: total > 0 ? (with2 / total) * 100 : 0 },
        { label: "3º pedido", count: with3, pct: total > 0 ? (with3 / total) * 100 : 0 },
        { label: "5º pedido", count: with5, pct: total > 0 ? (with5 / total) * 100 : 0 },
        { label: "10º pedido", count: with10, pct: total > 0 ? (with10 / total) * 100 : 0 },
      ],
      lostRevenue,
      inactiveCount: inactives.length,
    };
  }, [customers, ordersQuery.data]);

  const logMessage = async (params: {
    phone: string;
    name: string | null;
    text: string;
    type: string;
    sourceId?: string;
  }) => {
    if (!rid) return;
    await supabase.from("customer_messages").insert({
      restaurant_id: rid,
      customer_phone: params.phone,
      customer_name: params.name,
      direction: "outbound",
      message_text: params.text,
      message_type: params.type,
      source_id: params.sourceId || null,
      status: "sent",
    });
    queryClient.invalidateQueries({ queryKey: ["crm-messages"] });
  };

  return {
    customers, segments, filterBySegment,
    getCustomerReviews, getCustomerLoyalty, getCustomerOrders,
    getCustomerCampaignLogs, getCustomerNotes, getCustomerBehavior,
    replaceVariables, evaluateAutomation, logMessage,
    upsertNotes: upsertNotesMutation.mutateAsync,
    campaigns: campaignsQuery.data || [],
    activeCoupons: couponsQuery.data || [],
    automations: automationsQuery.data || [],
    recurrenceStats,
    isLoading: ordersQuery.isLoading,
    isError: ordersQuery.isError,
    refetch: ordersQuery.refetch,
    restaurant,
  };
}
