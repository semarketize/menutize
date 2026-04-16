

## Plano: corrigir cores laranja residuais nos fluxos do cardápio

### Problemas identificados (a partir dos prints)

1. **Badge contador no FAB do carrinho** — usa `Badge` variant default que tem `hover:bg-primary/80` (laranja). Deve permanecer branco em qualquer estado.
2. **Botão "Meus Pedidos" no carrinho** — variant `ghost` aplica `hover:bg-accent` (laranja) e o ícone `<ClipboardList>` herda cor primária do tema (laranja).
3. **Cor de fundo do `SheetContent` do carrinho** — usa `bg-background` (laranja claro do tema admin). Precisa ser fixo `#fafafa` para combinar com o cardápio público.
4. **Página "Meus Pedidos"**:
   - Botão "Voltar ao cardápio" usa variant `outline` que tem `hover:bg-accent` laranja.
   - Botão de voltar (ArrowLeft) variant `ghost` → hover laranja.
   - Fundo geral OK (`#fafafa`), mas Cards usam `hover:bg-accent/5` (laranja). Trocar para neutro.
   - **Histórico não aparece**: a Edge Function `search-orders-by-phone` busca por telefone formatado `(XX) XXXXX-XXXX` e em raw digits, mas se o pedido foi salvo num formato diferente (ex.: sem máscara, ou com formato 10 dígitos vs 11), não retorna. Precisa busca robusta usando `regexp_replace(customer_phone, '\D', '', 'g') = digits`.
5. **Página de Checkout**:
   - Inputs (`<Input>`, `<Textarea>`) usam `focus-visible:ring-ring` → laranja. Já existe `.menu-focus-ring` aplicado nos campos, **mas** o `ring-ring` padrão do Tailwind ainda dispara. Precisa remover/sobrescrever no `.menu-focus-ring`.
   - Botão "Aplicar" cupom (variant outline) → hover laranja.
   - Total no resumo do pedido (`text-primary` em "R$ 10,00") → laranja. Trocar para cor do tema via inline style.
   - Botão de voltar (ArrowLeft ghost) → hover laranja.
   - Hover no card de forma de pagamento usa `hover:bg-accent/5` (laranja sutil).

### Mudanças propostas

**1. `src/components/menu/CartSidebar.tsx`**
- Badge contador: remover variante padrão; usar `<div>` estilizado inline com `bg-white`, sem hover, com `border` na cor do tema (`primaryColor`).
- Botão "Meus Pedidos" (vazio e rodapé): substituir variant `ghost` por estilo inline; remover hover laranja; cor de texto/ícone neutra (`text-gray-600`) e em hover usar `primaryColor` via inline style (já parcialmente feito).
- `SheetContent`: adicionar `style={{ backgroundColor: "#fafafa" }}` para fundo neutro consistente.

**2. `src/pages/MyOrders.tsx`**
- Botão de voltar (ArrowLeft): adicionar handler hover inline com `primaryColor` em vez de variant ghost laranja → manter visual neutro.
- Botão "Voltar ao cardápio": trocar variant `outline` por `<Link>` estilizado inline com `borderColor: primaryColor` e `color: primaryColor`, sem hover laranja (hover preenche com `primaryColor + 0d`).
- Cards de pedido: trocar `hover:bg-accent/5` por estilo inline sutil com `primaryColor`.

**3. `src/pages/Checkout.tsx`**
- Botão de voltar (ArrowLeft): mesmo tratamento.
- Botão "Aplicar" cupom: trocar variant outline → estilo inline com `borderColor: primaryColor`.
- Total do resumo (linha 477) `text-primary` → `style={{ color: primaryColor }}`.
- Hover dos cards de forma de pagamento: trocar `hover:bg-accent/5` por handlers inline (`onMouseEnter/Leave` com `primaryColor + 0d`) ou classe neutra `hover:bg-gray-50`.

**4. `src/index.css`**
- Reforçar `.menu-focus-ring` para sobrescrever `focus-visible:ring-ring` (hoje só adiciona um segundo ring). Adicionar `&:focus-visible { --tw-ring-color: transparent; }` ou usar `box-shadow !important`.
- Alternativa mais limpa: adicionar utility `.menu-focus-ring` que zera o ring laranja padrão.

**5. `supabase/functions/search-orders-by-phone/index.ts`**
- Substituir as duas queries `.eq()` por uma única consulta usando RPC ou filtro robusto. Como filtro Postgres direto via supabase-js não suporta `regexp_replace` em `.filter()`, criar função SQL `search_orders_by_phone_digits(restaurant_id uuid, digits text)` que faz `WHERE regexp_replace(customer_phone, '\D', '', 'g') = digits`. Edge function passa a chamar a RPC.
- Migração SQL: criar a função `SECURITY DEFINER`.

### Arquivos afetados

| Arquivo | Tipo |
|---|---|
| `src/components/menu/CartSidebar.tsx` | edit |
| `src/pages/MyOrders.tsx` | edit |
| `src/pages/Checkout.tsx` | edit |
| `src/index.css` | edit (`.menu-focus-ring`) |
| `supabase/functions/search-orders-by-phone/index.ts` | edit |
| Nova migração SQL | create (função `search_orders_by_phone_digits`) |

### Resultado esperado

- Nenhum hover/foco laranja residual nos fluxos públicos (carrinho, checkout, meus pedidos).
- Todos os elementos interativos respeitam `theme_primary_color` do restaurante (roxo no print).
- Modal do carrinho com fundo neutro `#fafafa`.
- Busca por telefone em "Meus Pedidos" retorna histórico independente do formato salvo.

