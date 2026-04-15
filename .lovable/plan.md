

## Plano: Sincronização Completa do Controle de Caixa

### Problemas Identificados

1. **Operador não aparece nos turnos** — O `cash_registers` armazena `operator_id` (UUID) mas a UI nunca busca o nome do operador. Precisa fazer JOIN com `profiles` ou `restaurant_operators`.

2. **Fechamento vazio no turno aberto** — O valor "Esperado" só é calculado no momento do fechamento. Para turnos abertos, deveria mostrar o valor esperado em tempo real.

3. **Faturamento de R$10 não aparece** — Existe 1 pedido de R$10 (cartão crédito, balcão) no banco. O relatório busca os pedidos corretamente mas o card de "Movimentações" só mostra `cash_movements` manuais (zero registros). As vendas não estão sendo consideradas como "entradas financeiras".

4. **Vendas devem constar como entradas** — O conceito correto: vendas são entradas financeiras no caixa. O relatório deve unificar vendas + depósitos manuais como "Entradas" e saídas manuais como "Saídas", dando uma visão de fluxo de caixa real.

### Alterações

#### 1. Mostrar nome do operador nos turnos
- Na query de `cash_registers`, fazer JOIN com `profiles` para buscar `full_name` do operador
- Adicionar coluna "Operador" na tabela de Turnos do CashReport e no Histórico do CashRegister

#### 2. Calcular valor esperado em tempo real para turnos abertos
- Para o registro aberto, calcular: `abertura + depósitos - saídas + vendas em dinheiro do turno`
- Mostrar esse valor na coluna "Esperado" mesmo com caixa aberto (em vez de "—")
- No CashReport, buscar vendas do período do turno e somar ao esperado

#### 3. Incluir vendas como entradas no fluxo financeiro
- No card de "Movimentações", o valor de "Entradas" deve incluir: depósitos manuais + total de vendas do período
- Criar uma seção unificada "Fluxo de Caixa" que mostra:
  - Vendas (por pedido, como entradas automáticas)
  - Depósitos manuais
  - Saídas manuais
- Na tabela de movimentações, adicionar as vendas como linhas com tipo "Venda" e categoria automática (Balcão/Delivery/Mesa/Retirada)

#### 4. Sincronizar movimentações no CashReport
- A query de movimentações depende de `registers.length > 0` — se não há registros fechados no período mas há um aberto, as movimentações não aparecem
- Corrigir para incluir movimentações do registro aberto atual também
- Mostrar vendas realizadas durante cada turno na tabela de movimentações

#### 5. Resumo do turno no CashRegister (Caixa Atual)
- Quando o caixa está aberto, mostrar um resumo:
  - Total de vendas do turno
  - Vendas em dinheiro
  - Depósitos manuais
  - Saídas manuais
  - Saldo esperado em tempo real

### Arquivos Afetados

| Arquivo | Alteração |
|---------|-----------|
| `src/pages/admin/CashReport.tsx` | JOIN com profiles para operador; incluir vendas como entradas no card e tabela de movimentações; corrigir query de movements para incluir turno aberto; calcular esperado em tempo real |
| `src/pages/admin/CashRegister.tsx` | Adicionar coluna "Operador" no histórico; mostrar resumo financeiro do turno aberto (vendas + movimentações + saldo esperado) |
| `src/pages/admin/POS.tsx` | Incluir vendas no `cashBalance` do dropdown do caixa para mostrar saldo real |

Sem mudanças no banco de dados.

### Detalhes Técnicos
- Operador: query `cash_registers` com subquery para buscar nome do perfil (`profiles.full_name` via `operator_id = profiles.user_id`)
- Vendas como entradas: query orders no período do turno (`created_at >= opened_at`) e exibir junto com cash_movements
- Saldo esperado em tempo real: `opening_amount + deposits - withdrawals + cash_sales` (somente vendas em dinheiro afetam o caixa físico)
- Fluxo unificado: merge de arrays (orders como entradas + cash_movements) ordenados por `created_at`

