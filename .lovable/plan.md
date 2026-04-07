## Melhorar página de acompanhamento do pedido — WhatsApp + Link compartilhável

### Alterações em `src/pages/OrderTracking.tsx`

#### 1. Botão WhatsApp para o cliente

- Buscar o `phone` do restaurante na query existente (adicionar campo `phone` ao select)
- Adicionar botão "Falar com o restaurante" estilo WhatsApp (verde, com ícone SVG idêntico a logo do WhatsApp) abaixo dos detalhes do pedido
- O link inclui mensagem pré-formatada: `Olá! Gostaria de informações sobre o pedido #${order.order_number}`

#### 2. Botão "Copiar link do pedido"

- Adicionar botão com ícone de link/compartilhar que copia a URL atual (`/menu/{slug}/pedido/{orderId}`) para a área de transferência
- Usar `navigator.clipboard.writeText()` com feedback via toast "Link copiado!"
- Esse link é público e pode ser enviado ao cliente pela loja (via WhatsApp, SMS, etc.)
- Útil para futuras automações de notificação

#### 3. Melhorias visuais gerais

- Agrupar os botões de ação (WhatsApp, copiar link, novo pedido, avaliar) em uma seção mais organizada com layout vertical e ícones
- Adicionar o nome do restaurante no topo da página (já disponível na query)
- Mostrar tipo do pedido (Delivery/Retirada/Mesa) como badge junto ao status

### Arquivo alterado

1. `src/pages/OrderTracking.tsx` — adicionar WhatsApp, link compartilhável e melhorias visuais