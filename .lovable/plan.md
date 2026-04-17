

## Diagnóstico — o que ainda trava o cardápio

Depois das mudanças anteriores (Promise.all, MenuSkeleton, manualChunks, lazy nas imagens), ainda restam 7 gargalos reais:

### 🔴 Críticos (atrasam o "primeiro contato")

**1. Sem prefetch DNS/preconnect ao Supabase no `index.html`**
O HTML inicial só pré-conecta a `cdn.gpteng.co`. O primeiro request ao Supabase (restaurant + categories + products) abre conexão TLS do zero — em 4G isso custa 300-700ms antes do primeiro byte.

**2. Bundle do cardápio carrega libs do admin**
`PublicMenu` importa `Tables` types do Supabase (ok), mas `usePublicMenuData` e `useCart` puxam o client Supabase. OK. Porém o `MenuRouteFallback = null` no Suspense significa **tela branca** entre clicar "Adicionar ao carrinho" e o modal aparecer (CartSidebar lazy demora). Falso prefetch só dispara no `addItem`, tarde demais.

**3. `MenuSkeleton` pisca mesmo com cache quente**
`MenuLayout` mostra `<MenuSkeleton />` enquanto `isLoading === true`. React Query com `staleTime: 5min` deveria retornar cache instantaneamente em navegação de volta, mas o skeleton ainda renderiza por 1 frame porque `useQuery` retorna `isLoading: true` em mounts novos sem cache. Em mudança de rota interna (checkout → menu), o cache existe e não pisca — mas em refresh sim.

**4. Banner sem dimensões intrínsecas + sem placeholder srcset**
A `<img>` do banner é a LCP. Hoje:
- Sem `srcset` / `sizes` → mobile baixa imagem desktop (200KB+ desnecessários).
- Sem `width`/`height` HTML → causa CLS pequeno antes de carregar.
- Logo do restaurante (80x80) também sem dimensões e sem `loading="eager"` (é above-fold mas tratada como lazy).

### 🟡 Importantes (lentidão percebida)

**5. ProductCard re-renderiza tudo quando `searchQuery` muda**
`filteredProducts` é recalculado a cada keystroke e o array novo invalida memoização de **todos** os `<ProductCard>`. Em cardápio com 80+ produtos, digitar na busca trava 200-400ms no mobile médio. Fix: `React.memo` no ProductCard + `useMemo` em filtros + debounce no input de busca.

**6. `useEffect` de promos faz filter pesado em todo render do products array**
Linha 90-101 do PublicMenu: roda `products.filter(isSaleActiveToday)` toda vez que `products` muda (que é estável depois do load, mas mesmo assim corre na montagem). Movê-lo para fora ou memoizar.

**7. `MenuThemeContext` força re-render em cascata por uso de `style={{}}` inline em hover**
Cada ProductCard tem `onMouseEnter`/`onMouseLeave` que mutam `currentTarget.style.color` — isso é OK (não causa re-render React), mas o `themeValue` é objeto novo em cada render do PublicMenu se algo mudar acima. Já tem `useMemo` (linha 129) ✅. **Sem ação aqui.**

### 🟢 Polimento

**8. `RestaurantInfoSheet` e `SalesSheet` montam pesado mesmo fechados**
Já estão dentro do JSX com `open={false}` — Radix Dialog não monta children mas o componente roda. OK.

**9. `WhatsAppFAB` carrega sempre — minúsculo, ok.**

## Plano de correção

### Mudança 1 — Preconnect ao Supabase no HTML (ganho: ~300-700ms TTFB)
Em `index.html`, adicionar:
```html
<link rel="preconnect" href="https://srywjcuhdbgcsgzdwpzt.supabase.co" crossorigin>
<link rel="dns-prefetch" href="https://srywjcuhdbgcsgzdwpzt.supabase.co">
```
A conexão TLS abre **em paralelo** ao parse do JS, então o primeiro fetch da query do menu chega 300-700ms mais cedo no mobile.

### Mudança 2 — Prefetch do CartSidebar/Checkout no idle
- No `MenuLayout` (após carregar dados), disparar `requestIdleCallback(() => import('./Checkout'))` para o checkout estar pronto antes do usuário sequer adicionar item.
- Mesma coisa para `ProductModal` se ainda estiver em chunk separado.

### Mudança 3 — Banner responsivo + LCP otimizado
Criar componente `<RestaurantBanner>` que:
- Adiciona `width`/`height` HTML (ratio 16:9) → zero CLS.
- `loading="eager"` + `fetchpriority="high"` (já tem).
- `sizes="100vw"` para o browser baixar tamanho certo.
- **Importante**: adicionar `<link rel="preload" as="image" href={banner_url} fetchpriority="high">` injetado via `useEffect` no MenuLayout assim que o restaurant resolver — pula o tempo entre HTML parse e descoberta da imagem no DOM.

Logo: `loading="eager"` + `width={96} height={96}` HTML.

### Mudança 4 — Memoizar ProductCard + debounce na busca (ganho: 200-400ms por keystroke)
- Envolver `ProductCard` em `React.memo` com comparação custom (id + is_paused + image_url + price + sale_price).
- No `PublicMenu`, criar `useDeferredValue(searchQuery)` para input não bloquear paint.
- Memoizar `filteredProducts`, `featured`, `uncategorized`, `availableProducts` com `useMemo`.

### Mudança 5 — Skeleton com cache hit silencioso
No `MenuLayout`, usar `placeholderData: keepPreviousData` no `usePublicMenuData` e renderizar skeleton **só** se `isPending && !data`. Isso elimina o flash quando o usuário volta ao menu.

### Mudança 6 — Memoizar effect das promos
Mover o cálculo de `saleProducts.length === 0` para fora do effect ou usar `useMemo`. Pequeno ganho mas elimina trabalho redundante.

### Mudança 7 — Atualizar `<title>` do HTML para SEO
Trocar `<title>Menutize</title>` por algo descritivo (afeta share preview). Pequeno mas grátis.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `index.html` | preconnect/dns-prefetch ao Supabase + título melhor |
| `src/pages/MenuLayout.tsx` | preload banner, prefetch idle do Checkout, `placeholderData` no hook |
| `src/hooks/usePublicMenuData.ts` | adicionar `placeholderData: keepPreviousData` |
| `src/pages/PublicMenu.tsx` | `useDeferredValue` na busca, memoizar filtros, dimensões no logo, eager no logo |
| `src/components/menu/ProductCard.tsx` | `React.memo` + dimensões + `sizes` |
| `src/components/menu/RestaurantBanner.tsx` | **NOVO** — componente isolado do banner com preload e srcset |

## O que NÃO muda
- Schema, RLS, edge functions.
- Layout, cores, animações, comportamento do menu.
- Cart, checkout, modal de produto (já otimizados).

## Métricas esperadas
- TTFB primeira query: **-300 a -700ms** (preconnect)
- LCP mobile 4G: **~1.2s → ~0.8s** (preload do banner + dimensões)
- Tempo de digitação na busca em cardápio com 80 produtos: **~300ms → <50ms** (memo + deferred)
- Flash de skeleton ao voltar do checkout: **eliminado** (placeholderData)
- Adicionar item → modal carrinho abrir: **instantâneo** (prefetch idle)

## Testes pós-implementação
1. DevTools → Network throttle 4G → recarregar `/menu/:slug/delivery` → confirmar que conexão ao Supabase aparece "preconnect" (não TLS handshake no waterfall).
2. Lighthouse mobile → LCP < 1s, CLS < 0.02.
3. Cardápio com 80+ produtos → digitar rápido na busca → não trava.
4. Adicionar item → abrir carrinho → instantâneo, sem fallback.
5. Ir para checkout → voltar → cardápio aparece sem skeleton (cache quente).

