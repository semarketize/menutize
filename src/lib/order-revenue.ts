/**
 * Helpers para determinar se um pedido representa "receita real" para o
 * restaurante — ou seja, se o pagamento foi efetivamente recebido.
 *
 * Regra (alinhada com decisão do produto):
 *  - Pedidos com `payment_status = 'paid'` (PIX/cartão online confirmados pelo gateway)
 *  - Pedidos sem `payment_status` definido OU offline (`pending`, null) cujo
 *    `payment_method` é dinheiro/cartão presencial — pagamento ocorre no balcão
 *    ou na entrega, então o status do pedido (`completed`, `delivered`) define a receita.
 *  - Pedidos `awaiting_payment`, `failed`, `expired`, `refunded`, `chargeback`
 *    e `cancelled` NÃO entram na receita.
 */
const ONLINE_METHODS = new Set(["pix", "credit_card", "debit_card", "card"]);
const OFFLINE_METHODS = new Set(["cash", "money", "dinheiro", "card_terminal", "machine", "maquininha", "other"]);

export type OrderLike = {
  status?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
};

export function isRevenueOrder(o: OrderLike): boolean {
  if (!o) return false;
  if (o.status === "cancelled") return false;

  const ps = (o.payment_status ?? "").toLowerCase();
  const pm = (o.payment_method ?? "").toLowerCase();

  // Estornos/falhas — nunca contam.
  if (["refunded", "chargeback", "failed", "expired", "cancelled"].includes(ps)) return false;

  // Pagamento online confirmado.
  if (ps === "paid") return true;

  // Online aguardando — não conta.
  if (ps === "awaiting_payment") return false;

  // Sem payment_status (offline/legado): aceitamos se método é offline ou null,
  // pois o gateway não opera nesse fluxo. Pedidos com método online sem status
  // confirmado são considerados pendentes.
  if (!ps) {
    if (!pm) return true; // legado sem método declarado — confia no status do pedido
    if (OFFLINE_METHODS.has(pm)) return true;
    if (ONLINE_METHODS.has(pm)) return false; // online sem confirmação
    return true; // método customizado/desconhecido — assume offline
  }

  return false;
}

export function isRefundedOrder(o: OrderLike): boolean {
  const ps = (o.payment_status ?? "").toLowerCase();
  return ps === "refunded" || ps === "chargeback";
}

export function isAwaitingPayment(o: OrderLike): boolean {
  return (o.payment_status ?? "").toLowerCase() === "awaiting_payment";
}
