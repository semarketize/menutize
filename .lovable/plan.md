

## Plano: Relatório Financeiro Unificado com Abas

### Situação Atual
Existem duas páginas separadas na sidebar:
- **Relatórios Financeiros** (`/admin/reports`) — KPIs, gráficos de vendas, insights, ranking de produtos, análise por horário/dia
- **Relatório Caixa** (`/admin/cash-report`) — Turnos, fluxo de caixa (vendas + movimentações), operadores, formas de pagamento, exportação CSV

Ambas analisam os mesmos dados de pedidos mas com perspectivas diferentes. Ter duas páginas cria confusão e duplicação.

### Proposta
Unificar em **uma única página** chamada **"Relatórios"** com **abas** que organizam o conteúdo por perspectiva:

| Aba | Conteúdo |
|-----|----------|
| **Visão Geral** | KPIs (bruto, líquido, ticket médio, conversão, pedidos/dia, cancelados), insights automáticos, evolução diária |
| **Vendas** | Gráficos por horário, por dia da semana, por canal, por pagamento, ranking de produtos (top 10 + bottom 5) |
| **Caixa** | Turnos (com operador), fluxo de caixa unificado (vendas + movimentações manuais), saldo esperado em tempo real, botão de nova movimentação |
| **Exportar** | Botão CSV com relatório completo (tudo junto) |

### Alterações

#### 1. Criar página unificada (`src/pages/admin/Reports.tsx`)
- Reescrever com `Tabs` (Visão Geral, Vendas, Caixa)
- Manter o filtro de período no topo (compartilhado entre todas as abas)
- Aba "Visão Geral": KPIs + insights + evolução diária (do Reports atual)
- Aba "Vendas": gráficos de canal, pagamento, horário, dia da semana, produtos (do Reports atual)
- Aba "Caixa": turnos com operador, fluxo unificado, movimentações (do CashReport atual)
- Exportação CSV acessível de qualquer aba

#### 2. Remover página CashReport
- Deletar `src/pages/admin/CashReport.tsx`
- Remover rota `/admin/cash-report` do `App.tsx`

#### 3. Atualizar sidebar
- Remover "Relatório Caixa" da sidebar
- Renomear para apenas **"Relatórios"** (com ícone BarChart3)

#### 4. Hook unificado
- Estender `useReports.ts` para incluir queries de `cash_registers`, `cash_movements` e `profiles` (operadores)
- Ou manter queries separadas diretamente no componente (como o CashReport faz hoje)

### Arquivos Afetados

| Arquivo | Alteração |
|---------|-----------|
| `src/pages/admin/Reports.tsx` | Reescrita completa com abas unificadas |
| `src/pages/admin/CashReport.tsx` | Deletar |
| `src/components/AdminSidebar.tsx` | Remover "Relatório Caixa", renomear para "Relatórios" |
| `src/App.tsx` | Remover rota `/admin/cash-report` |
| `src/hooks/useReports.ts` | Sem alteração (já tem tudo para vendas) |

Sem mudanças no banco de dados.

### Detalhes Técnicos
- As abas usam `Tabs`/`TabsContent` do Radix, mantendo estado local
- O filtro de período fica acima das abas (compartilhado)
- A aba "Caixa" mantém toda a lógica de queries de `cash_registers`, `cash_movements`, `profiles` e `orders` do turno
- O botão de "Nova Movimentação" só aparece na aba Caixa
- O CSV exporta dados de todas as abas de uma vez

