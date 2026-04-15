

# Integração Completa do DRE e Fluxo de Caixa

## Problema Atual
Os dados financeiros estão fragmentados entre três fontes que não se comunicam totalmente:
- **Pedidos (orders)**: vendas por canal e forma de pagamento
- **Movimentações de caixa (cash_movements)**: entradas/saídas manuais registradas no controle de caixa
- **Despesas operacionais (operational_expenses)**: aluguel, fornecedores, folha, etc.

Atualmente:
- O **DRE** ignora as saídas do caixa (ex: "compra de insumos" registrada como retirada)
- O **Fluxo de Caixa** ignora as despesas operacionais (aluguel, folha, etc.)
- As movimentações de caixa do tipo "withdrawal" com categorias operacionais (compra_insumos, pagamento_funcionario) são despesas reais mas não aparecem no DRE

## Plano de Implementação

### 1. Integrar movimentações de caixa no DRE
**Arquivo:** `src/pages/admin/Reports.tsx` (dreData useMemo)

- Buscar `cash_movements` do período (já disponível via `movements`)
- Agrupar retiradas (withdrawals) por categoria e somar ao bloco de despesas operacionais do DRE
- Criar seção separada: "Despesas via Caixa" abaixo das despesas operacionais manuais
- O Resultado Operacional final passa a ser: `Receita Líquida - Despesas Operacionais - Retiradas de Caixa (operacionais)`
- Depósitos manuais entram como "Outras Receitas" acima do resultado

### 2. Integrar despesas operacionais no Fluxo de Caixa
**Arquivo:** `src/pages/admin/Reports.tsx` (cashFlowStatement useMemo)

- Adicionar `totalExpenses` e `expensesByCategory` ao cálculo do fluxo de caixa
- Nova seção "(-) DESPESAS OPERACIONAIS" no demonstrativo, entre as saídas manuais e o saldo final
- Atualizar o saldo final: `Saldo Inicial + Vendas + Depósitos - Retiradas - Despesas Operacionais`
- Incluir as despesas no gráfico de composição do fluxo

### 3. Atualizar exportação PDF/Excel
**Arquivo:** `src/lib/export-reports.ts`

- Garantir que os dados integrados (DRE com movimentações + Fluxo com despesas) são exportados corretamente
- Atualizar `buildExportData` para incluir os novos campos

### 4. Atualizar fluxo unificado
- Adicionar despesas operacionais ao `unifiedFlow` na aba Caixa, para que apareçam no extrato cronológico

## Detalhes Técnicos

### Mapeamento de categorias de cash_movements para o DRE
As categorias de retirada (`compra_insumos`, `pagamento_funcionario`, `manutencao`, `material_escritorio`) são despesas operacionais reais. Serão mapeadas com labels amigáveis e somadas ao bloco de despesas do DRE, separadas das despesas manuais (operational_expenses) para clareza.

### Evitar duplicidade
Se o restaurante registra a mesma despesa tanto como `operational_expense` quanto como `cash_movement`, haverá duplicidade. Para mitigar isso, as seções serão claramente separadas:
- "Despesas Operacionais (Registradas)" — da tabela operational_expenses
- "Saídas de Caixa (Retiradas)" — da tabela cash_movements

O resultado final soma ambas, mas o dono do restaurante consegue identificar cada fonte.

### Arquivos modificados
1. `src/pages/admin/Reports.tsx` — dreData, cashFlowStatement, unifiedFlow, buildExportData, UI do DRE e Fluxo de Caixa
2. `src/lib/export-reports.ts` — Atualizar seções de DRE e Fluxo de Caixa no PDF e Excel

