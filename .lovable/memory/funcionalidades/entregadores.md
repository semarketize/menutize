---
name: Módulo de Entregadores
description: CRUD de entregadores com atribuição ao pedido delivery no status out_for_delivery
type: feature
---
- Tabela `delivery_drivers`: name, phone, vehicle_type, is_active, restaurant_id
- Coluna `driver_id` (nullable) adicionada à tabela `orders`
- Novo status `out_for_delivery` no enum `order_status` (entre ready e delivered)
- Página `/admin/drivers` com CRUD completo (add/edit/toggle active)
- Ao mudar status para `out_for_delivery` em pedido delivery, dialog solicita seleção de entregador
- Entregador atribuído aparece no detalhe do pedido (Orders) e no rastreamento do cliente (OrderTracking)
- Fluxo: pending → confirmed → preparing → ready → out_for_delivery (selecionar entregador) → delivered
- Labels atualizados em Orders, KDS e OrderTracking
- Kanban agora tem 5 colunas incluindo "Saiu p/ Entrega"
- Ícone customizado de capacete de moto (`HelmetIcon`) na sidebar e página de entregadores
- CRM e resumo do cliente incluem pedidos com status `out_for_delivery`
- Detalhe do pedido mostra entregador mesmo se desativado após atribuição (usa allDrivers, não apenas activeDrivers)
- OrderTracking exibe nome do entregador para o cliente quando pedido está em trânsito
- Página `/admin/drivers` em formato de cards (grid responsivo) com métricas agregadas por entregador (entregas, em rota, ganho em taxas, ticket médio)
- Filtro de período global (Hoje/7d/30d/Mês/Tudo) recalcula stats; KPIs gerais no topo (total entregas, total taxas, mais ativo)
- Hook `useDriverStats` agrega 1 query única client-side (por driver_id); `useDriverOrders` lista pedidos detalhados; `useDriverLifetimeStats` calcula KPIs vida toda + média de avaliações via reviews
- `DriverDetailSheet` (clique no card) abre Sheet lateral com KPIs vida-toda, gráfico Recharts de entregas/dia (30d), filtros de período+status, tabela de histórico e export CSV
