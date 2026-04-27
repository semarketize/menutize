/**
 * Helper único para exibir o número visual do pedido.
 *
 * - `display_number` é a numeração sequencial **por restaurante** (começa em 1
 *   para cada restaurante e é gerada por trigger no banco).
 * - `order_number` é a numeração interna global (sequence compartilhada),
 *   mantida por compatibilidade com webhooks/integrações.
 *
 * Sempre que precisar mostrar "#NNN" em uma tela do dono do restaurante ou do
 * cliente final, use `getDisplayOrderNumber(order)`. O super admin pode optar
 * por mostrar `order_number` quando precisa de referência cross-tenant.
 */
export function getDisplayOrderNumber(
  order: { display_number?: number | null; order_number?: number | null } | null | undefined
): number | string {
  if (!order) return "";
  return order.display_number ?? order.order_number ?? "";
}

/** Versão tipada que aceita ambos campos vindos de selects parciais. */
export function formatOrderNumber(
  order: { display_number?: number | null; order_number?: number | null } | null | undefined
): string {
  const n = getDisplayOrderNumber(order);
  return n === "" ? "—" : `#${n}`;
}