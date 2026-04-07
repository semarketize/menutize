

## Corrigir acessibilidade do modal de produto

### Problema
O modal usa `Dialog` centralizado com `max-h-[90vh]` e uma imagem de altura fixa (`h-64`/`h-80`). No mobile, a imagem ocupa grande parte da viewport, e o `ScrollArea` com `max-h-[calc(90vh-16rem)]` não deixa espaço suficiente para o footer com botão de adicionar ao carrinho, que fica cortado ou inacessível.

### Solução
Transformar o modal em um layout de tela cheia no mobile (bottom-sheet style) e reorganizar o scroll para incluir tudo exceto o footer fixo.

### Mudanças em `src/components/menu/ProductModal.tsx`

1. **DialogContent**: No mobile, ocupar tela cheia com posicionamento bottom-aligned:
   - Classes: `max-h-[100dvh] h-full sm:h-auto sm:max-h-[90vh] rounded-t-2xl sm:rounded-lg inset-auto bottom-0 left-0 right-0 sm:left-[50%] sm:top-[50%] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:bottom-auto sm:right-auto`

2. **Imagem**: Reduzir altura no mobile de `h-64` para `h-48` (`sm:h-64`).

3. **ScrollArea**: Remover max-height fixo e usar `flex-1 overflow-auto` dentro de um container flex column que ocupa o espaço disponível entre a imagem e o footer.

4. **Footer**: Manter fixo na parte inferior com `mt-auto shrink-0`.

5. **Estrutura geral**: Envolver conteúdo em `flex flex-col h-full` para que o scroll ocupe o espaço restante entre imagem e footer.

