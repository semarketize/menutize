

## Correção: Link "Meus Pedidos" no carrinho dando 404

### Causa raiz

O `CartSidebar.tsx` navega para `/menu/${slugOrId}/my-orders` (em inglês), mas a rota no `App.tsx` está definida como `/menu/:slugOrId/meus-pedidos` (em português). Essa divergência causa o 404.

### Alteração

**`src/components/menu/CartSidebar.tsx`** — Corrigir as duas ocorrências (linhas 119 e 196) de `my-orders` para `meus-pedidos`:
- `navigate(\`/menu/${slugOrId}/my-orders\`)` → `navigate(\`/menu/${slugOrId}/meus-pedidos\`)`

