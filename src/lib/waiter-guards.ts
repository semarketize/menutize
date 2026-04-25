/**
 * Waiter Mode Guards
 * ------------------
 * Centraliza as validações que impedem que o fluxo do garçom (modo presencial,
 * acesso público via /waiter/:slug) interfira em recursos de intermediação
 * online: pagamentos via gateway (Pagar.me / Mercado Pago), automações de
 * WhatsApp e qualquer notificação outbound dirigida ao cliente.
 *
 * Princípio: pedidos abertos a partir do modo garçom representam consumo
 * presencial. A cobrança acontece no caixa físico, não há cliente remoto a
 * notificar e o restaurante não pode escolher método de pagamento online por
 * essa interface.
 */

/**
 * Lista de campos do registro `orders` relacionados a pagamento online.
 * Pedidos criados/atualizados pelo garçom NUNCA devem persistir nenhum deles.
 */
export const WAITER_FORBIDDEN_PAYMENT_FIELDS = [
  "payment_method",
  "payment_status",
  "payment_gateway_provider",
  "payment_details",
  "payment_qr_code",
  "payment_qr_code_image",
  "payment_expires_at",
  "payment_external_charge_id",
  "payment_external_checkout_id",
  "payment_external_pix_id",
  "payment_authorized_at",
  "payment_captured_at",
  "payment_cancelled_at",
  "payment_chargeback_at",
  "payment_failed_at",
  "payment_refunded_at",
  "payment_split_snapshot",
  "asaas_customer_id",
  "asaas_payment_id",
  "mp_payment_id",
  "mp_preference_id",
  "paid_at",
] as const;

/**
 * Sanitiza o payload de um pedido feito no modo garçom removendo qualquer
 * campo de pagamento online. Ajuda como camada defensiva caso algum dia o
 * fluxo passe a aceitar mais campos vindos do cliente.
 */
export function sanitizeWaiterOrderPayload<T extends Record<string, unknown>>(payload: T): T {
  const cleaned: Record<string, unknown> = { ...payload };
  for (const field of WAITER_FORBIDDEN_PAYMENT_FIELDS) {
    if (field in cleaned) {
      delete cleaned[field];
    }
  }
  return cleaned as T;
}

/**
 * Verifica se um pedido é "presencial" (mesa ou balcão). Usado para bloquear
 * disparos automáticos de WhatsApp — o cliente está no estabelecimento.
 */
export function isInHouseOrder(orderType: string | null | undefined): boolean {
  return orderType === "dine_in" || orderType === "counter";
}

/**
 * Mensagem padrão exibida ao usuário quando uma ação de pagamento online ou
 * notificação WhatsApp é bloqueada por estar dentro do fluxo do garçom.
 */
export const WAITER_BLOCK_PAYMENT_MESSAGE =
  "Pedidos do modo garçom são presenciais — a cobrança é feita no caixa, sem pagamento online.";

export const WAITER_BLOCK_WHATSAPP_MESSAGE =
  "Pedidos do modo garçom não disparam notificações de WhatsApp — o cliente está no estabelecimento.";