

## Plano: Unificar Vendas (Delivery + PDV + Mesa) no Controle de Caixa

### Problema Atual
1. O **Relatório de Caixa** (`CashReport.tsx`) filtra apenas `order_type = 'counter'` -- pedidos de delivery, retirada e mesa NÃO aparecem
2. O resumo do turno no dropdown do PDV (`shiftSales`) já inclui todos os pedidos, mas o relatório dedicado não
3. Existem 3 páginas separadas (PDV, Operadores, Relatório Caixa) sem conexão clara entre elas

### Solução

#### 1. Incluir TODOS os tipos de pedido no Relatório de Caixa
- Remover o filtro `.eq("order_type", "counter")` do `CashReport.tsx`
- Adicionar tabs/filtro por canal: **Todos**, **Balcão**, **Delivery**, **Retirada**, **Mesa**
- Adicionar coluna "Canal" na tabela de vendas para identificar a origem
- Labels: `counter` = "Balcão", `delivery` = "Delivery", `pickup` = "Retirada", `dine_in` = "Mesa"

#### 2. Incluir vendas em dinheiro de todos os canais no cálculo do caixa
- No fechamento de caixa (tanto em `POS.tsx` quanto `CashRegister.tsx`), calcular o `expected_closing_amount` incluindo vendas em dinheiro (`payment_method = 'cash'`) de **todos** os canais durante o período do turno
- Isso reflete a realidade: se um delivery pagou em dinheiro, esse valor entrou no caixa

#### 3. Adicionar KPIs por canal no Relatório
- Cards de resumo com breakdown: Balcão X%, Delivery Y%, Mesa Z%
- Gráfico de pizza por canal de venda (além do já existente por forma de pagamento)

#### 4. Link direto do PDV para o Relatório
- Adicionar item "Ver Relatório" no dropdown do caixa no PDV, com navegação para `/admin/cash-report`

### Arquivos Afetados

| Arquivo | Alteração |
|---------|-----------|
| `src/pages/admin/CashReport.tsx` | Remover filtro counter-only, adicionar tabs por canal, coluna "Canal", KPI por canal, gráfico por canal |
| `src/pages/admin/POS.tsx` | Incluir vendas cash de todos canais no `expected_closing_amount`; adicionar link "Ver Relatório" no dropdown |
| `src/pages/admin/CashRegister.tsx` | Incluir vendas cash de todos canais no cálculo de expected ao fechar |

Sem mudanças no banco de dados.

