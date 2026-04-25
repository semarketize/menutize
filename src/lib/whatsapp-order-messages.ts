import { pickOrderAutomationTemplate } from "@/lib/whatsapp-templates";

type RestaurantLike = {
  id: string;
  slug?: string | null;
  name?: string | null;
  phone?: string | null;
  delivery_time_min?: number | null;
  delivery_time_max?: number | null;
  pickup_time_min?: number | null;
  pickup_time_max?: number | null;
};

type OrderLike = {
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
};

type AutomationLike = {
  id: string;
  message_template?: string | null;
};

export type PaymentEventContext = {
  /** Código copia-e-cola do PIX */
  codigo_pix?: string | null;
  /** Validade formatada (string já renderizada) */
  validade_pix?: string | null;
  /** Link para a tela de pagamento (PIX ou cartão) */
  link_pagamento?: string | null;
  /** Motivo legível da recusa do cartão */
  motivo_recusa?: string | null;
};

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v || 0));

const STATUS_LABELS: Record<string, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  preparing: "Preparando",
  ready: "Pronto",
  out_for_delivery: "Saiu para entrega",
  delivered: "Entregue",
  cancelled: "Cancelado",
};

function extractItems(items: any): any[] {
  return Array.isArray(items) ? items : [];
}

export function buildOrderMessageContext(
  order: OrderLike,
  restaurant: RestaurantLike,
  payment?: PaymentEventContext,
) {
  const items = extractItems(order.items);
  const itemsText = items
    .map((item) => {
      const quantity = Number(item?.quantity || 1);
      const name = item?.name || "Item";
      const unitPrice = Number(item?.price || 0);
      return `• ${quantity}x ${name} — ${fmt(unitPrice * quantity)}`;
    })
    .join("\n");

  const addressParts = [
    order.delivery_street,
    order.delivery_number,
    order.delivery_complement,
    order.delivery_neighborhood,
  ].filter(Boolean);

  const addressText = order.order_type === "delivery"
    ? addressParts.length > 0
      ? `\n🏠 *Entrega:* ${addressParts.join(", ")}${order.delivery_cep ? ` — CEP ${order.delivery_cep}` : ""}`
      : order.delivery_address
        ? `\n🏠 *Entrega:* ${order.delivery_address}`
        : ""
    : "";

  const locationQuery = [
    order.delivery_street,
    order.delivery_number,
    order.delivery_neighborhood,
    order.delivery_cep,
  ].filter(Boolean).join(", ");

  const locationLink = order.order_type === "delivery" && locationQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locationQuery)}`
    : "";

  const etaText = order.order_type === "delivery"
    ? restaurant.delivery_time_min && restaurant.delivery_time_max
      ? `${restaurant.delivery_time_min}–${restaurant.delivery_time_max} min`
      : "em breve"
    : restaurant.pickup_time_min && restaurant.pickup_time_max
      ? `${restaurant.pickup_time_min}–${restaurant.pickup_time_max} min`
      : "em breve";

  const firstItemName = items[0]?.name || "pedido";
  const trackingLink = restaurant.slug
    ? `${window.location.origin}/menu/${restaurant.slug}/pedidos`
    : "";

  // Variáveis específicas dos eventos de pagamento.
  const codigoPix = payment?.codigo_pix ?? order.payment_qr_code ?? "";
  const validadePixSource = payment?.validade_pix ?? order.payment_expires_at ?? null;
  const validadePix = validadePixSource
    ? (() => {
        try {
          const date = new Date(validadePixSource);
          if (Number.isNaN(date.getTime())) return String(validadePixSource);
          return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(date);
        } catch {
          return String(validadePixSource);
        }
      })()
    : "";

  // Link de pagamento — usa /pagamento (PIX) por padrão; o caller pode sobrescrever.
  const paymentLink = payment?.link_pagamento
    ?? (restaurant.slug ? `${window.location.origin}/menu/${restaurant.slug}/pagamento/${order.id}` : "");

  const motivoRecusa = payment?.motivo_recusa ?? "Pagamento não autorizado pela operadora.";

  return {
    nome: order.customer_name || "Cliente",
    numero_pedido: String(order.order_number),
    status_pedido: STATUS_LABELS[order.status] || order.status,
    itens_pedido: itemsText || "• Pedido recebido",
    valor_total: fmt(order.total_amount),
    endereco_entrega: addressText,
    link_localizacao: locationLink,
    tempo_estimado: etaText,
    link_rastreamento: trackingLink,
    nome_restaurante: restaurant.name || "",
    telefone_restaurante: restaurant.phone || "",
    ultimo_produto: firstItemName,
    codigo_pix: codigoPix,
    validade_pix: validadePix,
    link_pagamento: paymentLink,
    motivo_recusa: motivoRecusa,
  };
}

export function renderOrderAutomationMessage(params: {
  triggerType: "post_order" | "status_update" | "pix_generated" | "card_declined";
  order: OrderLike;
  restaurant: RestaurantLike;
  automation?: AutomationLike | null;
  payment?: PaymentEventContext;
}) {
  const { triggerType, order, restaurant, automation, payment } = params;
  const context = buildOrderMessageContext(order, restaurant, payment);
  const template = pickOrderAutomationTemplate(triggerType, order.status, automation?.message_template);

  const message = Object.entries(context).reduce((acc, [key, value]) => {
    return acc.replace(new RegExp(`\\{${key}\\}`, "g"), value || "");
  }, template);

  return {
    message,
    sourceId: automation?.id ?? null,
  };
}