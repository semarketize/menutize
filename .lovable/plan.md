

## Suavizar animação de entrada do modal de produto

### Problema
O `DialogContent` base tem animações `slide-in-from-top-[48%]` e `slide-in-from-left-1/2` que fazem o modal "voar" do canto superior. Como o ProductModal sobrescreve o posicionamento mas não as animações, o efeito fica estranho.

### Solução
Sobrescrever as classes de animação no `DialogContent` do ProductModal para:
- **Mobile**: slide-up suave vindo de baixo (bottom-sheet style)
- **Desktop**: fade + zoom sutil (sem slide direcional)

### Mudança em `src/components/menu/ProductModal.tsx`

Linha 104 — adicionar classes de animação ao `DialogContent`, sobrescrevendo as do base:

```tsx
className="... data-[state=open]:slide-in-from-bottom-[100%] data-[state=closed]:slide-out-to-bottom-[100%] data-[state=open]:sm:slide-in-from-bottom-0 data-[state=closed]:sm:slide-out-to-bottom-0 data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-left-0 data-[state=open]:sm:slide-in-from-left-1/2 data-[state=closed]:sm:slide-out-to-left-1/2 data-[state=open]:sm:slide-in-from-top-[48%] data-[state=closed]:sm:slide-out-to-top-[48%]"
```

Isso faz o modal:
- No mobile: deslizar de baixo para cima (natural para bottom-sheet)
- No desktop: manter o fade+zoom padrão centralizado

