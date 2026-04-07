

## Corrigir carregamento infinito ao clicar "Finalizar Pedido"

### Diagnóstico

O botão "Finalizar Pedido" no `CartSidebar` navega para `/menu/${slug}/delivery/checkout`. O problema provável é um **mismatch de cache do React Query**: se o usuário acessou o cardápio via UUID (ex: `/menu/53be36a9.../delivery`), o cache da query está com a chave `["resolved-restaurant", "UUID"]`. Ao navegar para checkout, o `slug` usado vem do `CartContext` (ex: `pizzaria-de-teste-53be`), gerando a URL `/menu/pizzaria-de-teste-53be/delivery/checkout`. O `MenuLayout` então tenta resolver `"pizzaria-de-teste-53be"` como `slugOrId`, criando uma nova query que pode causar um flash de loading.

Além disso, há um problema potencial de **re-render desnecessário**: o `MenuLayout` usa `useResolvedRestaurant` que faz um novo fetch cada vez que o `slugOrId` muda, mesmo quando o restaurante já está carregado no `CartProvider`.

### Solução

**Arquivo: `src/components/menu/CartSidebar.tsx`**
- No botão "Finalizar Pedido", usar o `slugOrId` do `useParams()` ao invés do `slug` do `CartContext` para manter consistência na URL e evitar re-fetch:
  ```tsx
  const { slugOrId } = useParams<{ slugOrId: string }>();
  // ...
  navigate(`/menu/${slugOrId}/delivery/checkout`);
  ```
- Isso garante que a URL do checkout use o mesmo identificador da URL atual, mantendo o cache do React Query válido

**Arquivo: `src/pages/Checkout.tsx`**  
- Adicionar um timeout de segurança no `onSubmit` para evitar loading infinito caso a inserção do pedido nunca responda
- Garantir que erros de rede sejam capturados e exibidos ao usuário

### Arquivos alterados
1. `src/components/menu/CartSidebar.tsx` — Usar `slugOrId` do params ao invés de `slug` do cart
2. `src/pages/Checkout.tsx` — Adicionar proteção contra timeout na submissão

