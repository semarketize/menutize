

## Ajustar botão do carrinho mobile + adicionar botão flutuante do WhatsApp

### Problema atual
1. No mobile, o botão "Ver sacola" é uma barra larga (`fixed bottom-[4.5rem]`) que sobrepõe o `MobileBottomNav` e só aparece quando há itens — mas fica posicionado de forma que pode ficar escondido ou cobrir conteúdo
2. Não existe botão flutuante de WhatsApp no cardápio delivery
3. O texto diz "Ver sacola" mas deveria ser "Carrinho"

### Solução

**1. `src/components/menu/CartSidebar.tsx` — Trocar barra mobile por FAB compacto**
- Remover a barra larga mobile (linhas 36-50)
- No mobile, usar um botão circular (FAB) fixo no canto inferior direito, acima do `MobileBottomNav` (aprox. `bottom-20 right-4`)
- O FAB mostra o ícone `ShoppingBag` + badge com quantidade (similar ao desktop FAB que já existe)
- Unificar: um único FAB fixo para mobile e desktop, posicionado `bottom-20 right-4` no mobile e `bottom-6 right-6` no desktop
- O FAB só aparece quando `totalItems > 0`
- Renomear "Seu carrinho está vazio" mantém, e o título do sheet fica "Carrinho"

**2. `src/components/menu/WhatsAppFAB.tsx` — Novo componente de botão flutuante WhatsApp**
- Botão circular verde (WhatsApp brand color `#25D366`) fixo no canto inferior esquerdo
- Posição: `bottom-20 left-4` no mobile, `bottom-6 left-6` no desktop
- Ícone de `MessageCircle` (lucide) com cor branca
- Recebe `phone` como prop; se vazio, não renderiza
- Link abre `https://wa.me/55{phone}` em nova aba

**3. `src/pages/PublicMenu.tsx` — Integrar WhatsAppFAB**
- Importar e renderizar `<WhatsAppFAB phone={restaurant.phone} />` ao lado do `<CartSidebar />`
- Só exibir no modo delivery (não no dine_in)

### Layout dos FABs no mobile
```text
┌──────────────────────────┐
│       (conteúdo)         │
│                          │
│  [WhatsApp]    [Carrinho]│  ← bottom-20
│  left-4         right-4  │
├──────────────────────────┤
│  Início  Buscar  Promos  │  ← MobileBottomNav (h-14, bottom-0)
└──────────────────────────┘
```

### Arquivos alterados
1. `src/components/menu/CartSidebar.tsx` — FAB compacto unificado, sem barra larga
2. `src/components/menu/WhatsAppFAB.tsx` — Novo componente
3. `src/pages/PublicMenu.tsx` — Integrar WhatsAppFAB

