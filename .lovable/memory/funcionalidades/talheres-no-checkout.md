---
name: Talheres no Checkout
description: Pergunta sobre talheres descartáveis no checkout (delivery/retirada apenas). Configurável pelo restaurante em 2 níveis. Aparece em comprovante térmico, KDS, tracking e WhatsApp.
type: feature
---
# Talheres no Checkout

## Modelo
Pergunta exibida no fim do checkout, **só para `delivery` e `pickup`** (não em `dine_in`).
Default desligado/ligado controlado em `restaurants`:
- `cutlery_enabled` (bool, default `true`) — se a pergunta aparece
- `cutlery_ask_quantity` (bool, default `true`) — se também pede quantos kits

## Persistência (`orders`)
- `cutlery_requested boolean` — `true`/`false`/`null` (`null` = restaurante não perguntou ou pedido antigo)
- `cutlery_quantity integer` — 1 a 20; `null` quando resposta foi "não" ou restaurante só pergunta sim/não

Sem CHECK constraints. Validação via Zod no checkout (min 1, max 20).

## UI
- **Configuração:** `/admin/restaurante` → card "Talheres" (entre Agendamento e Mesas).
- **Cliente:** `Checkout.tsx` → card com `RadioGroup` Sim/Não + stepper de quantidade quando aplicável.
- **Default do RadioGroup:** **nenhuma opção marcada** — força escolha explícita do cliente.

## Pontos de exibição
- `print-receipt.ts` — linha "Talheres: Sim (3)" / "Talheres: Não" no comprovante 80mm
- `KitchenOrderCard.tsx` — badge sky com ícone `UtensilsCrossed`
- `kitchen-orders` edge function — selectiona `cutlery_requested, cutlery_quantity`
- `OrderTracking.tsx` — linha discreta no resumo do pedido
- `whatsapp-order-messages.ts` — anexa "🍴 *Talheres:* Sim (3)" no slot `endereco_entrega`

Sempre só renderiza quando `typeof cutlery_requested === "boolean"` (pedidos antigos não exibem).
