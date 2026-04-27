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
  cutlery_requested?: boolean | null;
  cutlery_quantity?: number | null;
};

type AutomationLike = {
  id: string;
  message_template?: string | null;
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

export function buildOrderMessageContext(order: OrderLike, restaurant: RestaurantLike) {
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

  const cutleryText =
    typeof order.cutlery_requested === "boolean"
      ? order.cutlery_requested
        ? `\n🍴 *Talheres:* Sim${order.cutlery_quantity ? ` (${order.cutlery_quantity})` : ""}`
        : "\n🍴 *Talheres:* Não"
      : "";

  return {
    nome: order.customer_name || "Cliente",
    numero_pedido: String(order.order_number),
    status_pedido: STATUS_LABELS[order.status] || order.status,
    itens_pedido: itemsText || "• Pedido recebido",
    valor_total: fmt(order.total_amount),
    endereco_entrega: addressText + cutleryText,
    link_localizacao: locationLink,
    tempo_estimado: etaText,
    link_rastreamento: trackingLink,
    nome_restaurante: restaurant.name || "",
    telefone_restaurante: restaurant.phone || "",
    ultimo_produto: firstItemName,
  };
}

export function renderOrderAutomationMessage(params: {
  triggerType: "post_order" | "status_update";
  order: OrderLike;
  restaurant: RestaurantLike;
  automation?: AutomationLike | null;
}) {
  const { triggerType, order, restaurant, automation } = params;
  const context = buildOrderMessageContext(order, restaurant);
  const template = pickOrderAutomationTemplate(triggerType, order.status, automation?.message_template);

  const message = Object.entries(context).reduce((acc, [key, value]) => {
    return acc.replace(new RegExp(`\\{${key}\\}`, "g"), value || "");
  }, template);

  return {
    message,
    sourceId: automation?.id ?? null,
  };
}