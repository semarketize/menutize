---
name: CRM de Clientes
description: Módulo CRM completo com base de clientes agregada por telefone, segmentação, campanhas WhatsApp e insights
type: feature
---
- Clientes agregados automaticamente por `customer_phone` da tabela `orders` (sem cadastro manual)
- Status: Novo (1 pedido), Ativo (<30 dias), Inativo (>30 dias)
- Segmentos: VIP (top 10%), Frequentes (5+), além dos status
- Campanhas via WhatsApp (`wa.me` deep links) com templates personalizáveis
- Tabelas: `customer_campaigns` e `customer_campaign_logs` com RLS por restaurant_id
- Perfil do cliente: histórico, produtos favoritos, fidelidade, avaliações
- Integrado com: cupons, loyalty_progress, reviews, Dashboard
- Rota: `/admin/crm` com 4 abas (Clientes, Segmentos, Campanhas, Insights)
- Sidebar: "Clientes (CRM)" no grupo Negócio
