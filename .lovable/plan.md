

## Melhorias visuais no cardápio público

Baseado nas imagens de referência e na spec fornecida, estas são as mudanças para alinhar o layout atual ao design projetado — mantendo a estrutura de componentes existente.

### Mudanças por arquivo

**1. `src/index.css` — Novos utilitários CSS**
- Adicionar `.shine-effect` com animação de brilho
- Adicionar `.scrollbar-hide` para ocultar scrollbar em scroll horizontal
- Alterar fundo padrão do menu para `bg-white` em vez de gradiente

**2. `src/pages/PublicMenu.tsx` — Layout principal**
- Fundo branco (`bg-white`) em vez do gradiente colorido
- Badge de status ABERTO/FECHADO: pill `rounded-full` verde/vermelho no canto superior direito do banner
- Cabeçalho: adicionar link "Ver mais >" com `ChevronRight` abaixo do nome + info "Pedido Mínimo" na mesma linha
- Linha de modo de entrega: `Entrega` com ícone + tempo estimado "Hoje / 45-60 min" à direita
- Seção "Em Destaque": scroll horizontal com `overflow-x-auto scrollbar-hide` em vez de grid
- Títulos de categorias em `uppercase`
- Preços em `text-green-700` em vez de `text-primary`
- Container máximo: `max-w-4xl` (era `max-w-5xl`)
- Adicionar componente `MobileBottomNav` com 3 botões (Início, Buscar, Promoções)
- Botão flutuante do carrinho no mobile: barra fixa com "Ver sacola" + total (em vez do FAB circular)

**3. `src/components/menu/ProductCard.tsx` — Estilos dos cards**
- Preço atual: `text-green-700` em vez de `text-primary`/`text-foreground`
- Preço riscado em promoção: `text-red-500` (era `text-muted-foreground`)
- Badge de promoção: `bg-red-600 text-white` em vez de `bg-primary`
- Hover no card: `hover:-translate-y-1` e transição suave na imagem (`group-hover:scale-105`)

**4. `src/components/menu/ProductModal.tsx` — Modal do produto**
- Preço em `text-green-700`
- Badge "Oferta Especial" em `bg-red-600`
- Botão adicionar em `bg-orange-600 hover:bg-orange-700`
- Campo observações com label

**5. `src/components/menu/CategoryNav.tsx` — Barra de categorias**
- Botão ativo: `bg-orange-600 text-white` com `shadow-lg`
- Inativo: `bg-white border-gray-200 text-gray-700`
- Scrollbar oculta com classe `scrollbar-hide`

**6. `src/components/menu/CartSidebar.tsx` — Carrinho**
- Desktop: manter Sheet lateral como está
- Mobile: substituir FAB circular por barra fixa na parte inferior com "Ver sacola R$ X,XX"
- Adicionar `shine-effect` no botão quando tem itens

### Novos componentes (dentro de `src/components/menu/`)

- `MobileBottomNav.tsx` — Barra de navegação inferior fixa (Início, Buscar, Promoções) com badge de contagem de promos

### Resumo visual

```text
┌─────────────────────────┐
│  BANNER          ABERTO │  ← pill verde
│  ┌──┐ Nome              │
│  │Lo│ Ver mais > │ Min   │
│  └──┘                   │
├─────────────────────────┤
│ [Todos] [Destaques] ... │  ← sticky, scrollbar oculta
├─────────────────────────┤
│ 🔍 Buscar no cardápio   │
│ Entrega        Hoje     │
│                45-60min │
│                         │
│ ⭐ Em Destaque ─────►   │  ← scroll horizontal
│ [card][card][card]►     │
│                         │
│ COMBOS                  │  ← uppercase
│ ┌────┬──────────┐       │
│ │ img│ nome     │       │  ← preço verde
│ └────┴──────────┘       │
│                         │
│ ┌─────────────────────┐ │
│ │ 🛒 Ver sacola R$32  │ │  ← barra fixa mobile
│ ├─────────────────────┤ │
│ │ 🏠  🔍  % Promoções │ │  ← bottom nav
│ └─────────────────────┘ │
└─────────────────────────┘
```

8 arquivos afetados, 1 novo componente. Estrutura de dados e rotas inalteradas.

