## Objetivo

Tornar a tela **Pedidos** (`/admin/pedidos` → `src/pages/admin/Orders.tsx`) uma visão completa e unificada da operação do restaurante, com:

1. **Painel de métricas** no topo (período-aware, respeita o filtro de período já existente).
2. **Visão unificada** (mesa, balcão, delivery, retirada) com indicadores claros de pagamento (pago online, pago offline, aguardando, cancelado-mas-pago, falhou).
3. **Numeração sequencial por restaurante** começando em 1 (sem quebrar o histórico nem conflitar com o histórico de outros restaurantes).

Tudo respeitando o RLS por `restaurant_id` e os helpers já existentes em `src/lib/payment-channel.ts` (`getPaymentChannel`, `isPaidOnline`, `isPaid`, `isAwaitingPayment`, `isPaymentFailed`).

---

## 1. Painel de métricas no topo

Novo componente local `OrdersMetricsPanel` renderizado entre o `PageHeader` e a `filter-bar`. Calcula tudo em memória a partir do array `orders` (já carregado pela query existente, que respeita o filtro de período). Sem novas queries — assim cada métrica reflete exatamente o que está sendo exibido na tabela/kanban.

**Cards exibidos (grid responsivo 2 → 3 → 6 colunas):**


| Card                     | O que mostra                               | Detalhe abaixo                                                                                                                                                   |
| ------------------------ | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Total no período**     | `orders.length`                            | Valor somado: `Σ total_amount`                                                                                                                                   |
| **Pagos**                | count onde `isPaid(o) === true`            | `Σ total_amount` desses                                                                                                                                          |
| **Pago online**          | count onde `isPaidOnline(o)`               | indica quanto entrou via gateway                                                                                                                                 |
| **Pago offline**         | count onde `isPaid(o) && !isPaidOnline(o)` | dinheiro/PIX/cartão na entrega já confirmado                                                                                                                     |
| **Aguardando pagamento** | `isAwaitingPayment(o)`                     | inclui PIX online não pago e cartão em análise                                                                                                                   |
| **Cancelados**           | `status === "cancelled"`                   | sub-rótulo: *"X foram pagos antes do cancelamento"* (quando `isPaid(o) && status==='cancelled'`) — atende explicitamente "pode ter sido cancelado, mas foi pago" |


**Linha extra: distribuição por tipo (chips compactos abaixo dos cards)**

Pequenos badges horizontais com contagem por `order_type`:

- 🛵 Delivery: N
- 🛍️ Retirada: N
- 🪑 Mesa: N
- 🧾 Balcão: N

**Total histórico do restaurante (chip à direita do `PageHeader`)**

Nova query separada e leve:

```ts
useQuery({
  queryKey: ["orders-lifetime-count", restaurant.id],
  queryFn: () => supabase
    .from("orders")
    .select("*", { count: "exact", head: true })
    .eq("restaurant_id", restaurant.id),
  staleTime: 5 * 60 * 1000,
});
```

Renderizado como badge: **"Total histórico: 1.234 pedidos"** ao lado do título — atende ao pedido *"contagem de pedidos que determinado restaurante já recebeu"*.

---

## 2. Visão unificada na tabela

A query atual (`select("*")`) **já traz** todos os tipos (mesa, balcão, delivery, retirada) e todos os status. O ponto fraco é a apresentação: o ícone de método de pagamento está lá, mas não fica claro se foi **pago** ou só **combinado**.

Mudanças em `src/pages/admin/Orders.tsx`:

**Coluna "Total" → mostrar status de pagamento ao lado do valor:**

- ✅ Verde "Pago" se `isPaid(o)` → diferenciar com sub-tag minúscula "online" / "offline" via `getPaymentChannel(o)`.
- 🟡 Amarelo "Aguardando" se `isAwaitingPayment(o)`.
- 🔴 Vermelho "Falhou" se `isPaymentFailed(o)`.
- ⚪ Cinza "A combinar" caso contrário.

Componente novo `PaymentStatusBadge` colocado no mesmo arquivo, alimentado pelos helpers já existentes — zero risco de divergência semântica.

**Coluna "Tipo"**: já existe (`orderTypeLabels`), mas hoje fica escondida em `md:`. Vou trazer para mobile também (badge compacto ao lado do nº do pedido) para reforçar a unificação.

**Caso especial "cancelado, mas foi pago"**: na linha de pedido cancelado, se `isPaid(o)`, exibir badge laranja extra **"Pago antes do cancelamento — verificar reembolso"** (já temos `getRefundStatus` em `src/lib/refund-status.ts`, vou reaproveitar — o badge de refund atual fica escondido/sutil, vou destacá-lo).

---

## 3. Numeração sequencial por restaurante (começando em 1)

**Diagnóstico**: a sequência `orders_order_number_seq` é global (default `nextval('orders_order_number_seq'::regclass)` na coluna `order_number`). Hoje no banco:


| Restaurante         | min | max | total |
| ------------------- | --- | --- | ----- |
| `53be36a9…`         | 1   | 38  | 36    |
| `89760067…` (atual) | 42  | 51  | 10    |


Por isso o restaurante atual começa em **#42**.

**Solução proposta** (compatível com histórico, sem riscos):

1. **Adicionar coluna nova** `display_number int` em `orders` (permite NULL).
2. **Criar função + trigger** `BEFORE INSERT` que calcula:
  ```sql
   NEW.display_number := COALESCE(
     (SELECT MAX(display_number) + 1 FROM orders WHERE restaurant_id = NEW.restaurant_id),
     1
   );
  ```
   Trigger usa `pg_advisory_xact_lock(hashtext(restaurant_id::text))` para evitar race condition em inserts concorrentes do mesmo restaurante.
3. **Backfill** dos pedidos existentes via migration:
  ```sql
   WITH ranked AS (
     SELECT id, ROW_NUMBER() OVER (PARTITION BY restaurant_id ORDER BY created_at, order_number) AS rn
     FROM orders
   )
   UPDATE orders o SET display_number = ranked.rn FROM ranked WHERE o.id = ranked.id;
  ```
4. **Frontend**: trocar `o.order_number` por `o.display_number ?? o.order_number` em todos os pontos de exibição (Orders, KDS, Kitchen, OrderTracking, MyOrders, KanbanCard, dialog de detalhes, impressão térmica, mensagens WhatsApp, busca por número).
  - Manter `order_number` no banco intocado — ele é referência interna/global e algumas integrações de webhook podem depender dele indiretamente.
5. **Busca por número** no filtro continua funcionando: passo a comparar contra `display_number` também (`String(o.display_number).includes(q) || String(o.order_number).includes(q)`).

**Por que assim e não resetar a sequência**: a sequência é compartilhada — não tem como "começar do 1 por restaurante" usando uma única sequence. Criar uma sequence por restaurante seria custoso e frágil. Coluna derivada + trigger é o padrão usado em multi-tenant para esse caso e mantém compatibilidade total com pedidos antigos.

---

## Arquivos afetados

- ✏️ `src/pages/admin/Orders.tsx` — painel de métricas, badge de pagamento na coluna Total, badge de tipo sempre visível, uso de `display_number`.
- ✏️ `src/pages/admin/KDS.tsx`, `src/pages/admin/KitchenView.tsx`, `src/pages/Kitchen.tsx`, `src/pages/OrderTracking.tsx`, `src/pages/MyOrders.tsx`, `src/components/kitchen/KitchenOrderCard.tsx`, `src/lib/print-receipt.ts`, `src/lib/thermal-printer.ts`, `src/lib/whatsapp-order-messages.ts` — substituir referências a `order_number` por `display_number ?? order_number` na exibição/mensagens (sem mexer em queries).
- ➕ Migration SQL: coluna `display_number`, função, trigger, backfill, índice `(restaurant_id, display_number)`.

---

## Fora de escopo (proposto deixar como está)

- Não vou mexer no `order_number` da tabela nem na `orders_order_number_seq` (compatibilidade com webhooks/integrações).
- Não vou alterar a página `SuperOrders` do super admin — lá o `order_number` global pode ser útil para suporte cross-tenant. Posso, se quiser, exibir os dois (ex.: `#3 (global #45)`).

---

Confirma para eu implementar tudo?