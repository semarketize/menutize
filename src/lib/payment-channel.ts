/**
 * payment-channel.ts
 * ----------------------------------------------------------------------------
 * Fonte única da verdade para distinguir pagamentos ONLINE (capturados via
 * gateway — Pagar.me, Mercado Pago, etc.) de pagamentos OFFLINE (combinados
 * para serem pagos no ato da entrega/retirada/mesa).
 *
 * Por que existe:
 *   - O enum `payment_method` no banco só guarda valores "puros"
 *     (`pix | credit_card | debit_card | cash | other`). Quando uma compra
 *     com cartão online vira PIX online, ou quando a recepção mostra "PIX"
 *     sem dizer se foi quitado, fica ambíguo.
 *   - As pistas reais ficam em `payment_gateway_provider`,
 *     `payment_external_charge_id`, `payment_external_pix_id`,
 *     `mp_payment_id` e `paid_at`.
 *   - Cada tela reinventava a heurística — esse arquivo centraliza.
 *
 * Use SEMPRE este módulo nas telas (Checkout/Tracking/Orders/MyOrders/POS)
 * em vez de comparar campos crus.
 */

import type { Tables } from "@/integrations/supabase/types";

/**
 * Estrutura mínima e tolerante: cada campo é opcional para que o helper
 * funcione mesmo quando o `.select(...)` da query trouxer só algumas colunas
 * (típico em telas como CardPayment/PixPayment que pedem subset enxuto).
 */
type OrderColumns = Tables<"orders">;
type Order = Partial<Pick<
  OrderColumns,
  | "payment_method"
  | "payment_status"
  | "payment_gateway_provider"
  | "payment_external_charge_id"
  | "payment_external_pix_id"
  | "mp_payment_id"
  | "paid_at"
  | "payment_details"
  | "order_type"
>>;

export type PaymentChannel = "online" | "offline" | "unknown";

/**
 * Diz se o pedido tem rastro de processamento por gateway online.
 * Não confunde com "pago" — apenas com "passou pelo gateway".
 */
export function hasGatewayTrace(order: Pick<Order, "payment_gateway_provider" | "payment_external_charge_id" | "payment_external_pix_id" | "mp_payment_id" | "payment_details">): boolean {
  if (!order) return false;
  if (order.payment_gateway_provider) return true;
  if (order.payment_external_charge_id) return true;
  if (order.payment_external_pix_id) return true;
  if (order.mp_payment_id) return true;
  const pd = (order.payment_details as Record<string, unknown> | null) || null;
  if (pd && typeof pd === "object") {
    if ((pd as any).provider) return true;
    if ((pd as any).external_charge_id) return true;
    if ((pd as any).external_pix_id) return true;
    if ((pd as any).mp_payment_id) return true;
  }
  return false;
}

/**
 * Canal do pagamento:
 *   - "online":  passou pelo gateway (independente de aprovado, em análise ou recusado).
 *   - "offline": combinado pra pagar na entrega/retirada/mesa (sem gateway).
 *   - "unknown": pedido ainda sem método definido.
 */
export function getPaymentChannel(order: Order | null | undefined): PaymentChannel {
  if (!order) return "unknown";
  if (hasGatewayTrace(order)) return "online";
  if (!order.payment_method) return "unknown";
  return "offline";
}

/** Pago e quitado pelo gateway online. Use para esconder "pague na entrega". */
export function isPaidOnline(order: Order | null | undefined): boolean {
  if (!order) return false;
  if (order.payment_status !== "paid") return false;
  return hasGatewayTrace(order) || Boolean(order.paid_at);
}

/** Pago/quitado por qualquer canal (online ou offline confirmado pelo restaurante). */
export function isPaid(order: Order | null | undefined): boolean {
  return order?.payment_status === "paid";
}

/** Aguardando confirmação (PIX online não pago, cartão em análise, etc.). */
export function isAwaitingPayment(order: Order | null | undefined): boolean {
  return order?.payment_status === "awaiting_payment";
}

/** Falhou no gateway (recusado, expirado). */
export function isPaymentFailed(order: Order | null | undefined): boolean {
  return order?.payment_status === "failed" || order?.payment_status === "expired";
}

/** Foi recusado pelo motor antifraude (não pelo banco). */
export function isAntifraudReproved(order: Order | null | undefined): boolean {
  if (!order) return false;
  const pd = (order.payment_details as Record<string, unknown> | null) || null;
  return Boolean(pd && (pd as any).antifraud_reproved === true);
}

/**
 * Rótulo do método de pagamento adaptado ao canal.
 * Ex.: payment_method="pix" + canal=offline  → "PIX na entrega"
 *      payment_method="pix" + canal=online   → "PIX"
 *      payment_method="credit_card" + online → "Cartão de crédito online"
 */
export function getPaymentMethodLabel(order: Order | null | undefined): string {
  if (!order || !order.payment_method) return "Não definido";
  const channel = getPaymentChannel(order);
  const m = order.payment_method;

  if (channel === "online") {
    switch (m) {
      case "pix": return "PIX (online)";
      case "credit_card": return "Cartão de crédito (online)";
      case "debit_card": return "Cartão de débito (online)";
      case "cash": return "Dinheiro";
      case "other": return "Outro";
    }
  }

  // offline / unknown
  switch (m) {
    case "pix": return "PIX na entrega";
    case "credit_card": return "Cartão de crédito na entrega";
    case "debit_card": return "Cartão de débito na entrega";
    case "cash": return "Dinheiro na entrega";
    case "other": return "A combinar";
  }
  return String(m);
}

/** Rótulo curto sem sufixo de canal. Útil para tabelas/badges compactos. */
export function getPaymentMethodShortLabel(method: Order["payment_method"] | null | undefined): string {
  switch (method) {
    case "pix": return "PIX";
    case "credit_card": return "Crédito";
    case "debit_card": return "Débito";
    case "cash": return "Dinheiro";
    case "other": return "Outro";
    default: return "—";
  }
}

/**
 * Texto curto pra explicar onde/como o cliente vai pagar quando ainda não pagou.
 * Não usar quando isPaidOnline=true (nesse caso o pagamento já está fechado).
 */
export function getPendingPaymentInstruction(order: Order | null | undefined): string | null {
  if (!order || isPaidOnline(order)) return null;
  if (!isAwaitingPayment(order)) return null;
  const channel = getPaymentChannel(order);
  if (channel !== "offline") return null;

  const where =
    order.order_type === "pickup" ? "retirada" :
    order.order_type === "dine_in" ? "mesa" : "entrega";

  switch (order.payment_method) {
    case "cash": {
      const pd = (order.payment_details as Record<string, unknown> | null) || null;
      const needsChange = pd && (pd as any).needs_change;
      const changeFor = pd && Number((pd as any).change_for || 0);
      if (needsChange && changeFor) {
        const fmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
        return `Tenha ${fmt.format(changeFor)} em mãos no ato da ${where}.`;
      }
      return `Tenha o valor exato em mãos no ato da ${where} (sem troco).`;
    }
    case "pix":
      return `Você fará o PIX direto pro restaurante no ato da ${where}.`;
    case "credit_card":
    case "debit_card":
      return `O pagamento será feito na maquininha no ato da ${where}.`;
    default:
      return `Pagamento será combinado no ato da ${where}.`;
  }
}