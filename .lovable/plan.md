

## Ajuste fino de tematização do cardápio público

### Problemas identificados

1. **Cor de fundo** — Deve ser sempre `#fafafa`, sem opção de alteração pelo admin
2. **Botão "Meus Pedidos"** no CartSidebar — hover ainda laranja (usa classes padrão, não usa `primaryColor`)
3. **SalesSheet (Promoções)** — título hardcoded `text-pink-600`, ícone rosa, sem usar cor primária
4. **Checkout.tsx** — Toda a página não tem tematização: botão "Confirmar Pedido", contornos de inputs focados, radio buttons de pagamento, zonas de entrega, tudo usa `primary` (laranja do Tailwind)
5. **Focus ring dos inputs/textarea** — Contorno de foco usa `ring-ring` (laranja hardcoded do tema Tailwind), precisa usar cor do restaurante
6. **Admin "Cor de Fundo"** — Remover o campo de edição de cor de fundo na aba Aparência

### Alterações planejadas

| Arquivo | O que muda |
|---|---|
| `src/pages/PublicMenu.tsx` | Fundo fixo `bg-[#fafafa]` em vez de `bg-white` |
| `src/components/menu/CartSidebar.tsx` | Botão "Meus Pedidos" hover usa `primaryColor` inline |
| `src/components/menu/SalesSheet.tsx` | Título e ícone usam `primaryColor` via `useMenuTheme()` |
| `src/pages/Checkout.tsx` | Buscar `theme_primary_color` e `theme_secondary_color` do restaurante; envolver com `MenuThemeProvider`; aplicar cor primária nos botões, radio buttons, zone selectors, e focus rings dos inputs |
| `src/components/menu/MobileBottomNav.tsx` | Botão "Promoções" badge usa cor primária em vez de `bg-pink-600` |
| `src/pages/admin/Restaurant.tsx` | Remover campo "Cor de Fundo" da aba Aparência |
| `src/index.css` | Criar classe utilitária `.menu-input-focus` que aplica cor primária via CSS variable no focus ring |

### Abordagem para focus rings dinâmicos

No `Checkout.tsx`, injetar `--menu-primary` como CSS variable no container e criar uma classe utilitária que substitui o `focus-visible:ring-ring` padrão por `focus-visible:ring-[var(--menu-primary)]`. Aplicar via `className` nos inputs/textarea do checkout. Alternativamente, usar `style` inline nos wrappers de `FormControl`.

### Regras mantidas
- Fundo sempre `#fafafa` (fixo)
- Preço sempre verde (não mexer)
- Badge "Oferta" permanece vermelho
- WhatsApp FAB permanece verde

