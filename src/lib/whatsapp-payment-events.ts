import { supabase } from "@/integrations/supabase/client";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import {
  renderOrderAutomationMessage,
  type PaymentEventContext,
} from "@/lib/whatsapp-order-messages";

type OrderForEvent = {
  id: string;
  order_number: number;
  status: string;
  order_type: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  total_amount: number;
  items?: any;
  delivery_address?: string | null;
  delivery_street?: string | null;
  delivery_number?: string | null;
  delivery_complement?: string | null;
  delivery_neighborhood?: string | null;
  delivery_cep?: string | null;
  payment_qr_code?: string | null;
  payment_expires_at?: string | null;
  payment_method?: string | null;
  restaurant_id: string;
};

type RestaurantForEvent = {
  id: string;
  slug?: string | null;
  name?: string | null;
  phone?: string | null;
  delivery_time_min?: number | null;
  delivery_time_max?: number | null;
  pickup_time_min?: number | null;
  pickup_time_max?: number | null;
};

type EventTrigger = "pix_generated" | "card_declined";

/**
 * Verifica via `customer_messages` se já enviamos esse evento para esse pedido,
 * evitando duplicatas em re-renders / polling. Usa `source_id = order.id` +
 * `message_type = trigger`.
 */
async function alreadySent(
  restaurantId: string,
  orderId: string,
  trigger: EventTrigger,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("customer_messages")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("source_id", orderId)
    .eq("message_type", trigger)
    .limit(1)
    .maybeSingle();

  if (error) {
    // Em caso de erro de leitura, prefere NÃO enviar para evitar spam.
    console.warn("[whatsapp-payment-events] alreadySent check failed", error);
    return true;
  }
  return !!data;
}

/**
 * Busca a automação ativa configurada pelo restaurante para o trigger.
 * Se não houver, usa o template padrão (default) embarcado no código.
 */
async function loadAutomation(restaurantId: string, trigger: EventTrigger) {
  const { data } = await supabase
    .from("campaign_automations")
    .select("id, message_template, is_active")
    .eq("restaurant_id", restaurantId)
    .eq("trigger_type", trigger)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data || null;
}

export async function dispatchPaymentEvent(params: {
  trigger: EventTrigger;
  order: OrderForEvent;
  restaurant: RestaurantForEvent;
  payment?: PaymentEventContext;
}) {
  const { trigger, order, restaurant, payment } = params;

  if (!order.customer_phone) return { skipped: "no_phone" } as const;
  // Pedidos no salão (modo garçom / dine_in) não disparam mensagens automáticas.
  if (order.order_type === "dine_in") return { skipped: "dine_in" } as const;

  if (await alreadySent(order.restaurant_id, order.id, trigger)) {
    return { skipped: "already_sent" } as const;
  }

  const automation = await loadAutomation(order.restaurant_id, trigger);

  const { message } = renderOrderAutomationMessage({
    triggerType: trigger,
    order,
    restaurant,
    automation,
    payment,
  });

  if (!message.trim()) return { skipped: "empty_message" } as const;

  try {
    await invokeWhatsAppSend({
      restaurant_id: order.restaurant_id,
      to_phone: order.customer_phone,
      customer_name: order.customer_name,
      message,
      message_type: trigger,
      source_id: order.id,
      order_id: order.id,
    });
    return { sent: true } as const;
  } catch (err: any) {
    // Se o WhatsApp não estiver conectado, falhamos em silêncio para não
    // bloquear o fluxo de pagamento. O log fica no console para debug.
    console.warn("[whatsapp-payment-events] dispatch failed", trigger, err?.message);
    return { error: err?.message || "send_failed" } as const;
  }
}