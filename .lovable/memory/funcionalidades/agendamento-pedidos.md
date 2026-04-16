---
name: Agendamento de Pedidos
description: Cliente pode agendar data/hora para receber pedido no checkout, admin configura em Informações
type: feature
---
- Campos `scheduled_date` e `scheduled_time` na tabela `orders`
- Config `scheduling_config` (jsonb) na tabela `restaurants`: enabled, min_advance_hours, max_advance_days
- UI no Checkout com inputs de date/time quando agendamento está ativo
- Badge de agendamento visível no Kanban, KDS e detalhes do pedido
- Configuração na aba "Informações" do Restaurant settings
