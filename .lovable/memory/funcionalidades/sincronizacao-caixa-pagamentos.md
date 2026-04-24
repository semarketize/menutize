---
name: Sincronização Caixa × Pagamentos Online
description: Webhook do Pagar.me lança automaticamente cash_movement (deposit) no caixa aberto quando payment_status=paid; relatórios e CRM filtram por receita real (paid OU pago offline)
type: feature
---

## Regra de receita real (helper `src/lib/order-revenue.ts`)

Pedido conta como receita quando:
- `payment_status='paid'` (online confirmado pelo gateway), OU
- `payment_status` nulo/vazio E `payment_method` é offline (cash, dinheiro, maquininha, other)

NUNCA conta: `awaiting_payment`, `failed`, `expired`, `refunded`, `chargeback`, `cancelled` (status do pedido).

## Lançamento automático no caixa

- O webhook `pagarme-webhook` insere um `cash_movement` (type='deposit', source='online_payment', operator_id=null) quando o pagamento é confirmado, vinculando ao `order_id`.
- Idempotência garantida pelo índice único parcial `(cash_register_id, order_id) WHERE order_id IS NOT NULL`.
- Se nenhum caixa estiver aberto para o restaurante, o lançamento é ignorado silenciosamente (extrato Pagar.me continua refletindo o pagamento).

## Coluna `source` em cash_movements

- `manual` (default) — sangria/suprimento manual no PDV/Caixa.
- `online_payment` — venda online paga via gateway (PIX/cartão).
- `pdv_sale` — reservado para vendas presenciais futuras.

## Telas que aplicam o filtro de receita

- `useReports` (Relatórios) — KPIs, breakdowns e gráficos.
- `useDashboardStats` (Dashboard) — vendas de hoje, mês, gráfico 7d, top produtos.
- `useCRM` — métricas de cliente, RFV, segmentação.
- `CustomerProfile` — exibe badges visuais (Pago / Estornado / Aguardando pgto / Pgto falhou) ao lado do status do pedido.
