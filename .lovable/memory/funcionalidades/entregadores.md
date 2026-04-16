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
- Entregador atribuído aparece no detalhe do pedido
- Fluxo: pending → confirmed → preparing → ready → out_for_delivery (selecionar entregador) → delivered
- Labels atualizados em Orders, KDS e OrderTracking
- Kanban agora tem 5 colunas incluindo "Saiu p/ Entrega"
