

## Corrigir botão do carrinho invisível

### Causa raiz
O botão do carrinho usa classes CSS que **não existem**:
- `h-13 w-13` — Tailwind não tem `h-13`/`w-13` por padrão (vai de `h-12` para `h-14`)
- `animate-bounce-once` — não está definida no `tailwind.config.ts` nem no CSS

Sem dimensões válidas, o botão fica com tamanho zero e invisível.

### Correção

**`src/components/menu/CartSidebar.tsx`**
- Trocar `h-13 w-13` → `h-12 w-12` (48px, tamanho adequado)
- Remover `animate-bounce-once` (classe inexistente)
- Manter o `ring-2 ring-orange-300 ring-offset-2` para destaque

**`src/components/menu/WhatsAppFAB.tsx`**
- Manter `h-11 w-11` (44px, levemente menor que o carrinho para hierarquia visual)

### Posicionamento final (sem sobreposição)
- **Carrinho**: `bottom-[8.5rem] right-4` mobile / `bottom-[4.5rem] right-6` desktop
- **WhatsApp**: `bottom-20 right-4` mobile / `bottom-6 right-6` desktop

Isso dá ~1rem de gap entre os dois botões no mobile.

### Arquivo alterado
1. `src/components/menu/CartSidebar.tsx` — corrigir classes inválidas

