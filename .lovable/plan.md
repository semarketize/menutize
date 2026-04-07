

## Melhorar transição do carrinho para o checkout

### Problema
Ao clicar "Finalizar Pedido", o Sheet fecha e a navegação acontece sem feedback visual. O usuário fica sem saber se algo está acontecendo, especialmente se a página de checkout demora um pouco para carregar.

### Solução
Adicionar um estado de loading no botão "Finalizar Pedido" com um pequeno delay para o Sheet fechar suavemente antes de navegar.

### Alterações

**`src/components/menu/CartSidebar.tsx`**
- Adicionar estado `navigating` que mostra um spinner no botão ao clicar
- Fechar o Sheet com um pequeno delay (300ms) antes de navegar, para que a animação de fechar complete
- Trocar o texto do botão para "Aguarde..." com ícone Loader2 durante a transição
- Código do onClick:
  ```
  setNavigating(true)
  setOpen(false)
  setTimeout(() => navigate(...), 300)
  ```

### Arquivo alterado
1. `src/components/menu/CartSidebar.tsx`

