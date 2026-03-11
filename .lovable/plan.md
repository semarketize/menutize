

## Fase 5 - Relatórios de Vendas

### Resumo
Nova página `/admin/reports` com gráficos de vendas, filtros por período, ranking de produtos mais vendidos e resumo financeiro.

### Arquivos

1. **Novo**: `src/pages/admin/Reports.tsx` - Página principal de relatórios
   - Filtro de período com presets (Hoje, 7 dias, 30 dias, Mês atual, Personalizado) usando date inputs
   - Cards resumo: total vendas, ticket médio, total pedidos, pedidos cancelados
   - Gráfico de barras (recharts) de vendas por dia no período
   - Gráfico de pizza por tipo de pedido (delivery/pickup/dine_in)
   - Tabela ranking dos 10 produtos mais vendidos (extraídos do JSONB `items` dos pedidos)
   - Tabela de vendas por método de pagamento

2. **Novo**: `src/hooks/useReports.ts` - Hook com queries filtradas por período
   - Query de pedidos no período selecionado (excluindo cancelados para totais financeiros)
   - Agregação client-side: vendas por dia, por tipo, por produto, por pagamento
   - Retorna dados formatados para os gráficos e tabelas

3. **Editado**: `src/components/AdminSidebar.tsx` - Adicionar item "Relatórios" com ícone `BarChart3`

4. **Editado**: `src/App.tsx` - Adicionar rota `/admin/reports` e import

### Detalhes técnicos
- Sem migração SQL necessária - tudo baseado em queries à tabela `orders` existente
- Produtos mais vendidos extraídos do campo JSONB `items` (cada item tem `product_id`, `name`, `quantity`, `price`)
- Filtro de período usa estado local com `startDate` e `endDate`, passados ao hook
- Usa recharts (já instalado) para BarChart e PieChart

