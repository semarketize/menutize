## Busca de pedido pelo cliente — Página "Meus Pedidos"

### Abordagem

Criar uma rota dedicada `/menu/{slug}/meus-pedidos` onde o cliente digita seu telefone e encontra seus pedidos recentes naquele restaurante. Sem alterar o layout do cardápio. Podendo ser acessado através do modal do carrinho através de um botão discreto que direciona para essa página.

Além disso, salvar o último pedido em `localStorage` após o checkout para acesso rápido.

### Alterações

**1. Salvar pedido no localStorage após checkout (`src/pages/Checkout.tsx`)**

- Após criar o pedido com sucesso (linha ~342), salvar em `localStorage` um array de pedidos recentes: `{ orderId, orderNumber, slugOrId, createdAt }`
- Manter no máximo os últimos 10 pedidos por slug

**2. Criar página `src/pages/MyOrders.tsx**`

- Campo de busca por telefone (com máscara)
- Ao buscar, consulta a tabela `orders` filtrando por `customer_phone` e `restaurant_id`
- Exibe lista dos pedidos encontrados com: número do pedido, status (badge), data, total
- Cada item é clicável e leva ao `/menu/{slug}/pedido/{orderId}`
- Também exibe automaticamente pedidos salvos no localStorage (sem precisar digitar telefone)
- Layout simples: campo de busca no topo, lista abaixo, botão "Voltar ao cardápio"

**3. Adicionar rota no `src/App.tsx**`

```
<Route path="/menu/:slugOrId/meus-pedidos" element={<MyOrders />} />
```

**4. Adicionar link na OrderTracking (`src/pages/OrderTracking.tsx`)**

- Na seção de botões de ação, adicionar "Meus pedidos" como link para `/menu/{slug}/meus-pedidos`

### Arquivos alterados

1. `src/pages/Checkout.tsx` — salvar pedido no localStorage após sucesso
2. `src/pages/MyOrders.tsx` — nova página de busca de pedidos por telefone
3. `src/App.tsx` — adicionar rota `/menu/:slugOrId/meus-pedidos`
4. `src/pages/OrderTracking.tsx` — link para "Meus pedidos"