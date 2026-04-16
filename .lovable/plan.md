
## Problema

O botão "voltar" nas páginas de PIX e Cartão navega pra `/menu/${slug}` — rota que **não existe**. As rotas reais são `/menu/:slug/delivery` e `/menu/:slug/mesa`. Resultado: cai no 404 (NotFound).

## Solução

Buscar `order_type` do pedido (já disponível na tabela `orders`) e construir a URL correta de retorno:

| `order_type` | Rota de retorno |
|---|---|
| `delivery` ou `pickup` | `/menu/:slug/delivery` |
| `dine_in` | `/menu/:slug/mesa` |
| (sem dado / fallback) | `/menu/:slug/delivery` |

Usar `navigate(target)` **sem `replace: true`** — assim o botão "voltar" do navegador também funciona naturalmente do cardápio pro home.

## Arquivos a alterar

**1. `src/pages/PixPayment.tsx`**
- Adicionar `order_type` ao `select(...)` da query.
- Reescrever `backToMenu()` pra montar URL conforme `order.order_type`.

**2. `src/pages/CardPayment.tsx`**
- Adicionar `order_type` ao `select(...)` da query.
- Reescrever `backToMenu()` com a mesma lógica.

## Detalhe técnico

```ts
const backToMenu = () => {
  const target = restaurant?.slug || slugOrId;
  if (!target) return navigate("/", { replace: true });
  const mode = order?.order_type === "dine_in" ? "mesa" : "delivery";
  navigate(`/menu/${target}/${mode}`);
};
```

Sem mudanças em rotas, banco ou outras páginas.
