

## Corrigir posicionamento do botão do carrinho no mobile

### Problema
O botão "Ver sacola" no mobile (`CartSidebar.tsx`, linha 36) usa `fixed bottom-14`, que cola exatamente na borda superior do `MobileBottomNav` (que tem `h-14`). Com o `safe-area-bottom` do nav e possíveis variações de viewport, o botão invade o espaço do menu inferior. O comportamento de sumir ao scrollar para cima pode ser causado por interação com o viewport do navegador mobile.

### Solução

**Arquivo: `src/components/menu/CartSidebar.tsx`**
- Alterar o posicionamento do botão mobile de `bottom-14` para `bottom-[4.5rem]` (~72px), criando folga entre o botão e o nav inferior
- Reduzir margens laterais de `left-4 right-4` para garantir que não fique grudado nas bordas

**Arquivo: `src/components/menu/MobileBottomNav.tsx`**
- Garantir que o z-index do nav (`z-40`) não conflite com o botão do carrinho (`z-50`) — já está correto, apenas confirmar

Mudança é mínima: apenas ajustar a classe `bottom-14` → `bottom-[4.5rem]` no botão mobile do carrinho.

