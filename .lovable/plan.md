

## Corrigir transição carrinho → checkout + animação de entrada

### Problema

Ao clicar "Finalizar Pedido", o sheet fecha (`setOpen(false)`) mas a navegação só ocorre 300ms depois via `setTimeout`. Nesse intervalo, o botão flutuante do carrinho reaparece mostrando "Aguarde" brevemente antes de navegar. Isso causa o "bugzinho" visual.

### Correções

**1. `src/components/menu/CartSidebar.tsx` — Eliminar o flash do FAB**

- Esconder o `SheetTrigger` (botão flutuante) quando `navigating` é `true`, não apenas desabilitar o botão dentro do sheet
- Navegar imediatamente ao invés de esperar 300ms. O sheet fecha sozinho quando o componente desmonta na navegação

```tsx
const handleCheckout = () => {
  setNavigating(true);
  setOpen(false);
  navigate(`/menu/${slugOrId}/delivery/checkout`);
};
```

- No render do trigger: `{totalItems > 0 && !navigating && ( <SheetTrigger> ... )}`

**2. `src/pages/Checkout.tsx` — Animação fade-in/slide-up**

- Envolver o conteúdo principal da página em um `div` com classes de animação na entrada:
```tsx
<div className="animate-fade-up min-h-screen ...">
```
- Usar o keyframe `fade-up` já existente no `tailwind.config.ts` (de 0,4s ease-out com translateY)

### Arquivos alterados
1. `src/components/menu/CartSidebar.tsx` — navegação imediata + esconder FAB durante transição
2. `src/pages/Checkout.tsx` — adicionar classe `animate-fade-up` no wrapper principal

