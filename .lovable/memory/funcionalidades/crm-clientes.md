---
name: CRM de Clientes
description: Módulo CRM completo com base de clientes agregada por telefone, segmentação RFV, campanhas WhatsApp, tags/notas, cohort e insights
type: feature
---
- Clientes agregados automaticamente por `customer_phone` da tabela `orders` (sem cadastro manual)
- Status do perfil: Novo (1 único pedido), Ativo (recorrente com pedido nos últimos 30 dias), Inativo (sem pedido há +30 dias)
- **Segmentação para campanhas**: o filtro "Ativos" inclui TODOS os clientes com pedido nos últimos 30 dias (novos + recorrentes); "Inativos" inclui todos sem pedido recente. Ou seja, novo e ativo NÃO são mutuamente exclusivos para fins de envio em massa
- Segmentos disponíveis: Todos (toda a base), Ativos, Inativos, Novos, VIP (top 10% por valor), Frequentes (5+ pedidos)
- **Aba Campanhas com wizard guiado**: grid de cards de segmentos sempre visível ("para quem você quer enviar?") + alerta proeminente quando WhatsApp está desconectado + botão "Conectar agora" linkando `/admin/whatsapp-api`
- **Segmentação RFV** (Recência, Frequência, Valor) com matriz visual e 6 segmentos automáticos (Campeões, Leais, Promessas, Em Risco, Precisam Atenção, Hibernando)
- **Tags e Notas** por cliente (tabela `customer_notes` com RLS)
- **Cupom Automático**: botão "Enviar Cupom" cria cupom único no sistema e abre WhatsApp
- **Histórico de Campanhas** no perfil do cliente (via `customer_campaign_logs`)
- **Exportação CSV/Excel** da base de clientes completa
- **Análise de Cohort**: tabela de retenção mensal com heatmap
- **Diagnóstico de Recorrência**: intervalo médio entre pedidos, funil de retenção, receita em risco
- Campanhas via WhatsApp (`wa.me` deep links) com templates personalizáveis
- **Agendamento de campanhas**: cada campanha pode ser enviada agora ou agendada para uma data/hora específica (`customer_campaigns.scheduled_for`). A fila usa `whatsapp_send_queue.scheduled_for` para segurar o despacho. Status possíveis: `draft` | `scheduled` | `sent` | `failed`. UI mostra badge "Agendada" com data/hora e badge "Falha" quando enfileiramento falha.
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
