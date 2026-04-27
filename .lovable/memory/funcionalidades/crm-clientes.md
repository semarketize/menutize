---
name: CRM de Clientes
description: Módulo CRM completo com base de clientes agregada por telefone, segmentação RFV, campanhas WhatsApp, tags/notas, cohort e insights
type: feature
---
- Clientes agregados automaticamente por `customer_phone` da tabela `orders` (sem cadastro manual)
- Status: Novo (1 pedido), Ativo (<30 dias), Inativo (>30 dias)
- Segmentos: VIP (top 10%), Frequentes (5+), além dos status
- **Segmentação RFV** (Recência, Frequência, Valor) com matriz visual e 6 segmentos automáticos (Campeões, Leais, Promessas, Em Risco, Precisam Atenção, Hibernando)
- **Tags e Notas** por cliente (tabela `customer_notes` com RLS)
- **Cupom Automático**: botão "Enviar Cupom" cria cupom único no sistema e abre WhatsApp
- **Histórico de Campanhas** no perfil do cliente (via `customer_campaign_logs`)
- **Exportação CSV/Excel** da base de clientes completa
- **Análise de Cohort**: tabela de retenção mensal com heatmap
- **Diagnóstico de Recorrência**: intervalo médio entre pedidos, funil de retenção, receita em risco
- Campanhas via WhatsApp (`wa.me` deep links) com templates personalizáveis
- Tabelas: `customer_campaigns`, `customer_campaign_logs`, `customer_notes` com RLS por restaurant_id
- Perfil do cliente: histórico, produtos favoritos, fidelidade, avaliações, tags, notas, campanhas recebidas
- Rota: `/admin/crm` com 5 abas (Clientes, RFV, Segmentos, Campanhas, Insights)
- Sidebar: "Clientes (CRM)" no grupo Negócio
- **Automações padrão da plataforma** (auto-criadas com `trigger_config.is_default=true`, sempre ativas, mensagem editável mas tipo de gatilho/ativação travados):
  1. Confirmação de Pedido (`post_order`)
  2. Atualização de Status (`status_update`)
  3. Lembrete de Retirada (`pickup_reminder`, 10min)
  4. Pedir Avaliação (`review_request`, 1h após entrega)
  5. Aniversário do Cliente (`birthday`, no dia)
