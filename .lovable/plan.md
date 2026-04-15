

## Plano: Relatórios Financeiros Completos (estilo BPO Financeiro)

### Situação Atual
A página de Relatórios tem 4 KPIs básicos (vendas, ticket médio, pedidos, cancelados), gráfico de vendas por dia, pizza por tipo de pedido, ranking de produtos e tabela de pagamentos. O hook `useReports` já busca todos os pedidos do período e calcula métricas derivadas no front-end.

### Objetivo
Transformar em **"Relatórios Financeiros"** — um painel estratégico completo para o dono do restaurante, com métricas financeiras profundas que simulam um BPO financeiro.

### Alterações

#### 1. Renomear e atualizar header
- Título: **"Relatórios Financeiros"**
- Descrição: "Visão completa da operação financeira do seu restaurante"
- Sidebar: Renomear de "Relatórios" para "Relatórios Financeiros"
- Adicionar "Ontem" como preset de período

#### 2. Expandir KPIs (2 linhas de cards)
Linha 1 (existente, melhorada):
- **Faturamento Bruto** (total de vendas)
- **Ticket Médio**
- **Total de Pedidos**
- **Cancelados** (com % de cancelamento)

Linha 2 (novos):
- **Faturamento Líquido** (vendas - taxas de entrega)
- **Taxa de Conversão** (pedidos concluídos vs total)
- **Receita por Canal** (melhor canal com valor)
- **Pedidos/Dia** (média diária)

#### 3. Novos gráficos e seções

**Análise por Horário** (gráfico de barras)
- Distribuição de pedidos por faixa horária (6h-9h, 9h-12h, 12h-15h, 15h-18h, 18h-21h, 21h-00h)
- Identifica horários de pico

**Evolução Diária** (gráfico de linha ou área)
- Vendas + Qtd pedidos sobrepostos no mesmo gráfico com dois eixos Y

**Receita por Canal** (gráfico de barras horizontais)
- Delivery, Balcão, Mesa, Retirada com valor absoluto e %

**Comparativo com Período Anterior**
- Calcular variação % vs período anterior equivalente (ex: 7d atual vs 7d anterior)
- Exibir setas de tendência (verde/vermelho) nos KPIs

#### 4. Tabelas estratégicas expandidas

**Produtos Mais e Menos Vendidos** (top 10 + bottom 5)
- Adicionar coluna de % de participação na receita

**Análise de Pagamentos**
- Adicionar coluna de % do total

**Resumo por Dia da Semana**
- Tabela: Seg, Ter, Qua... com total de vendas e pedidos por dia da semana
- Identifica quais dias são mais fortes

#### 5. Seção de Insights Automáticos
- Cards com textos gerados automaticamente a partir dos dados:
  - "Seu melhor dia foi Sexta com R$ X em vendas"
  - "Delivery representa X% do faturamento"
  - "Horário de pico: 19h-21h com Y pedidos"
  - "Ticket médio caiu X% vs período anterior"

### Arquivos Afetados

| Arquivo | Alteração |
|---------|-----------|
| `src/hooks/useReports.ts` | Adicionar métricas: faturamento líquido, análise por horário, por dia da semana, comparativo período anterior, taxa de conversão, pedidos/dia |
| `src/pages/admin/Reports.tsx` | Redesign completo com novas seções, gráficos, tabelas e insights |
| `src/components/AdminSidebar.tsx` | Renomear "Relatórios" → "Relatórios Financeiros" |

Sem mudanças no banco de dados — tudo calculado a partir dos dados de pedidos existentes.

### Detalhes Técnicos
- O hook `useReports` fará uma segunda query para o período anterior (para comparativos)
- Análise por horário usa `getHours()` do `created_at` para agrupar
- Dia da semana usa `getDay()` do `created_at`
- Faturamento líquido = `total_amount - delivery_fee`
- Taxa de conversão = pedidos não-cancelados / total de pedidos

