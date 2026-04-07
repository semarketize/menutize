

## Corrigir travamento de status + adicionar exclusão de pedidos

### Diagnóstico do travamento

Não há triggers no UPDATE da tabela `orders` — o banco está limpo. O problema é que o client Supabase às vezes trava quando o token de autenticação está sendo renovado simultaneamente (erro `Lock broken by another request with the 'steal' option` visível nos logs). Quando isso acontece, a Promise do `.update()` nunca resolve, e `isPending` fica `true` para sempre, bloqueando todos os botões.

### Correções em `src/pages/admin/Orders.tsx`

#### 1. Timeout no mutationFn
Envolver a chamada do Supabase em um `Promise.race` com timeout de 10 segundos. Se o Supabase não responder, a Promise rejeita, o `onError` dispara, e o botão é liberado.

```typescript
const withTimeout = <T,>(promise: Promise<T>, ms = 10000): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timeout")), ms)),
  ]);
```

#### 2. Mutation de exclusão de pedidos
Adicionar uma nova `useMutation` para deletar pedidos com confirmação via `AlertDialog` (não `window.confirm`). O botão de excluir aparecerá:
- Na tabela: como ícone de lixeira na coluna de ações
- No dialog de detalhes: como botão "Excluir Pedido" abaixo do "Cancelar Pedido"
- No Kanban card: acessível pelo dialog de detalhes

#### 3. Importações adicionais
- `Trash2` do lucide-react
- `AlertDialog` components do shadcn

#### 4. Fluxo da exclusão
- Clicar em excluir abre um AlertDialog perguntando "Tem certeza que deseja excluir o pedido #{number}? Esta ação não pode ser desfeita."
- Ao confirmar, chama `supabase.from("orders").delete().eq("id", id)`
- Se o pedido estava selecionado no dialog, fecha o dialog
- Invalida a query para atualizar a lista

### Arquivo alterado
1. `src/pages/admin/Orders.tsx` — timeout na mutation de status, nova mutation de exclusão, AlertDialog de confirmação, botão de excluir na tabela e no dialog

