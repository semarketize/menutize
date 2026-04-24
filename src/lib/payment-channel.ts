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
    const p = pd as Record<string, any>;
    // Provedor / gateway
    if (p.provider) return true;
    if (p.gateway) return true;
    if (p.gateway_provider) return true;
    if (p.payment_gateway_provider) return true;
    // IDs externos diretos
    if (p.external_charge_id) return true;
    if (p.external_pix_id) return true;
    if (p.external_payment_id) return true;
    if (p.external_checkout_id) return true;
    if (p.external_customer_id) return true;
    if (p.charge_id) return true;
    if (p.transaction_id) return true;
    if (p.payment_id) return true;
    // Mercado Pago
    if (p.mp_payment_id) return true;
    if (p.mp_preference_id) return true;
    // Pagar.me
    if (p.pagarme_charge_id) return true;
    if (p.pagarme_order_id) return true;
    if (p.pagarme_transaction_id) return true;
    // Asaas
    if (p.asaas_payment_id) return true;
    if (p.asaas_customer_id) return true;
    // PIX online (QR code gerado pelo gateway)
    if (p.qr_code) return true;
    if (p.qr_code_url) return true;
    if (p.qr_code_image) return true;
    if (p.pix_qr_code) return true;
    if (p.pix_copy_paste) return true;
    // Cartão tokenizado / antifraude
    if (p.card_brand) return true;
    if (p.card_last_four) return true;
    if (p.last_four) return true;
    if (p.installments) return true;
    if (p.acquirer_name) return true;
    if (p.antifraud_score !== undefined) return true;
    if (p.antifraud_reproved !== undefined) return true;
    // Sub-objeto credit_card / pix vindo do gateway
    if (p.credit_card && typeof p.credit_card === "object") return true;
    if (p.pix && typeof p.pix === "object") return true;
    if (p.gateway_response && typeof p.gateway_response === "object") return true;
  }
  // Campos diretos da tabela orders ainda usados pelo MP
  if ((order as any).asaas_payment_id) return true;
  if ((order as any).payment_external_checkout_id) return true;
  if ((order as any).payment_qr_code) return true;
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
  // Se tem rastro de gateway, é online aprovado.
  if (hasGatewayTrace(order)) return true;
  // Fallback: payment_status=paid + paid_at + qualquer pista no payment_details
  // de que não foi confirmação manual (operador) significa online.
  const pd = (order.payment_details as Record<string, any> | null) || null;
  const manuallyConfirmed = Boolean(
    pd && (pd.confirmed_manually || pd.manual_confirmation || pd.confirmed_by_operator)
  );
  if (manuallyConfirmed) return false;
  // paid_at sozinho NÃO basta: pedidos offline confirmados também recebem paid_at.
  // Só consideramos online quando há rastro de gateway.
  return false;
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