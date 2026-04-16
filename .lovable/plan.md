

# Modulo de Entregadores

## O que sera feito

Criar um sistema completo de gestao de entregadores integrado ao fluxo de pedidos delivery.

## Banco de dados

**Nova tabela `delivery_drivers`:**
- `id`, `restaurant_id`, `name`, `phone`, `is_active`, `created_at`, `updated_at`
- RLS: admin do restaurante + super_admin

**Nova coluna na tabela `orders`:**
- `driver_id` (uuid, nullable) — referencia ao entregador atribuido

## Nova pagina `/admin/drivers`

Pagina CRUD de entregadores com:
- Lista de entregadores (nome, telefone, status ativo/inativo)
- Botao adicionar/editar/desativar entregador
- Dialog simples com campos: Nome, Telefone, Ativo (switch)

## Integracao com Pedidos (Orders.tsx)

Quando o admin muda o status de um pedido delivery para **"saiu para entrega"** (ou status equivalente — provavelmente ao marcar como "Pronto" ou criar um novo status `out_for_delivery`):
- Exibir um dialog/select para escolher o entregador antes de confirmar
- Salvar o `driver_id` no pedido
- Mostrar o nome do entregador no detalhe do pedido

Como o enum `order_status` atual nao tem "saiu para entrega", vou adicionar o valor `out_for_delivery` ao enum para representar esse estado intermediario entre "pronto" e "entregue".

## Alteracoes no fluxo de status

```text
pending → confirmed → preparing → ready → out_for_delivery → delivered
                                                  ↑
                                          Selecionar entregador
```

## Sidebar

Adicionar link "Entregadores" na secao "Operacao" do AdminSidebar com icone `Bike` ou `Truck`.

## Arquivos afetados

1. **Migration SQL** — tabela `delivery_drivers`, coluna `driver_id` em orders, novo valor no enum `order_status`
2. **`src/pages/admin/Drivers.tsx`** — nova pagina CRUD
3. **`src/pages/admin/Orders.tsx`** — dialog de selecao de entregador ao mudar para `out_for_delivery`, exibir entregador no detalhe
4. **`src/components/AdminSidebar.tsx`** — novo link
5. **`src/App.tsx`** — nova rota `/admin/drivers`
6. **`src/pages/admin/KDS.tsx`** — incluir novo status no fluxo se necessario
7. **Labels de status** — adicionar "Saiu p/ Entrega" em todos os mapas de status (Orders, KDS, OrderTracking)

