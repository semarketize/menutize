

## Plano: Dashboard Estratégico com KPIs Avançados

### Situação Atual
O dashboard exibe 5 cards (Vendas Hoje, Pedidos Pendentes, Produtos Ativos, Total do Mês, Avaliação Média), um gráfico de vendas de 7 dias e uma tabela de pedidos recentes. Faltam métricas estratégicas essenciais para gestão do negócio.

### Novos KPIs e Seções

**Cards principais (reorganizar para 6 cards, 3x2 no desktop):**
1. Vendas Hoje (mantém, com variação vs ontem)
2. Pedidos Hoje (total de pedidos do dia, não só pendentes)
3. Ticket Médio (vendas hoje / qtd pedidos hoje)
4. Total do Mês (mantém)
5. Pedidos Pendentes (mantém, link para pedidos)
6. Avaliação Média (mantém)

**Nova seção: Top 5 Produtos Mais Vendidos (hoje/semana/mês)**
- Ranking com nome do produto, quantidade vendida, faturamento gerado
- Extrai dados do campo JSONB `items` dos pedidos
- Seletor de período (Hoje / 7 dias / 30 dias) inline

**Nova seção: Vendas por Tipo de Pedido**
- Gráfico de pizza/donut: Delivery vs Retirada vs Mesa vs Balcão
- Mostra percentual e valor de cada tipo

**Nova seção: Vendas por Forma de Pagamento**
- Barras horizontais: PIX, Dinheiro, Cartão, etc.
- Dados do campo `payment_method` dos pedidos do mês

**Melhorias no gráfico existente:**
- Manter o gráfico de vendas 7 dias
- Adicionar linha de ticket médio sobreposta

**Tabela de pedidos recentes:** mantém como está

### Detalhes Técnicos

**Arquivo `src/hooks/useDashboardStats.ts`:**
- Adicionar query para pedidos do mês com `items`, `order_type`, `payment_method` (para calcular top produtos, distribuição por tipo e por pagamento)
- Calcular ticket médio (salesToday / ordersToday)
- Processar JSONB `items` para extrair ranking de produtos
- Retornar: `ordersToday`, `avgTicket`, `topProducts`, `ordersByType`, `ordersByPayment`

**Arquivo `src/pages/admin/Dashboard.tsx`:**
- Reorganizar cards para 6 (grid 2x3 mobile, 3x2 md, 6x1 lg)
- Adicionar seção Top Produtos com mini-tabela e seletor de período
- Adicionar gráfico donut (Recharts PieChart) para tipos de pedido
- Adicionar barras horizontais para formas de pagamento
- Tudo com estados vazios amigáveis ("Nenhuma venda ainda")

**Nenhuma mudança no banco de dados** — todos os dados já existem nas tabelas `orders` e `products`.

