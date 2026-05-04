---
name: Suporte e Feedback
description: FAB no admin para abrir tickets e enviar feedback/NPS, painel super admin em /superadmin/atendimento
type: feature
---
- Tabelas: support_tickets, support_ticket_messages, platform_feedback (RLS multi-tenant por restaurant_id; super_admin tem acesso total).
- FAB único em AdminLayout (canto inferior direito) com 2 ações: ticket de suporte e feedback/NPS.
- Validação por triggers SQL (não CHECK): nps_score 0-10 com nps_category derivada (promotor/neutro/detrator).
- Painel: /superadmin/atendimento com 3 tabs (Tickets, Feedback, NPS). Item no grupo Operação da SuperAdminSidebar.
- Realtime ativo nas 3 tabelas.
