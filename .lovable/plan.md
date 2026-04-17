

## Diagnóstico — por que o cardápio fica lento

Identifiquei **6 gargalos reais** no fluxo `/menu/:slug/delivery`:

### 1. Cascata de queries (waterfall)
Hoje: `MenuLayout` busca restaurant → renderiza → `PublicMenu` monta → busca **outra vez** o restaurant + categories + products. São **3 round-trips em série** quando podiam ser **1 + 2 paralelas**.

### 2. Restaurant duplicado no cache
`useResolvedRestaurant` (queryKey `['resolved-restaurant', slug]`) e a query interna do `PublicMenu` (queryKey `['public-restaurant', restaurantId]`) buscam a mesma linha — Supabase é chamado 2x.

### 3. LoadingScreen aparecendo "do nada"
Toda navegação entre rotas lazy (PublicMenu → Checkout, voltar pro menu, etc.) dispara o `<Suspense fallback={<LoadingScreen />}>` global, que mostra a tela cheia com logo. Para o usuário parece que o app reiniciou.

### 4. Imagens sem lazy/dimensões
`<img>` dos produtos não têm `loading="lazy"`, `decoding="async"` nem `width/height`. Em mobile com 30+ produtos, navegador baixa tudo de cara → bloqueia paint do LCP.

### 5. Banner causa layout shift
Hero do restaurante renderiza com altura fixa só quando `restaurant` chega. Antes disso, header pula → CLS alto.

### 6. Sem persistência de cache entre navegações
Cliente abre cardápio → vai pro checkout → volta → React Query mantém só 1 min (`staleTime`) e revalida. Em 3G isso re-busca tudo.

## Plano de correção

### Mudança 1 — Eliminar cascata e duplicação
- `MenuLayout` busca restaurant **+ categories + products em paralelo** (Promise.all em hook único `usePublicMenuData`).
- Passa o restaurant resolvido pro filho via **outlet context** (`<Outlet context={{ restaurant }} />`).
- `PublicMenu` consome via `useOutletContext()` em vez de re-buscar.
- Resultado: **3 requests em paralelo, 1 round-trip** em vez de 3 sequenciais.

### Mudança 2 — Loading inteligente (sem flash)
- Trocar `<LoadingScreen />` global por **`null`** (ou skeleton mínimo) no `Suspense` das rotas filhas do menu.
- Manter LoadingScreen só no boot inicial do app.
- Adicionar **skeleton dedicado** para o cardápio (header + grid de cards cinza) que aparece só quando dados de fato carregando, evitando flash branco.
- Pré-carregar `Checkout.tsx` quando carrinho tem item (`import("./Checkout")` no addItem) para abertura instantânea.

### Mudança 3 — Imagens otimizadas
Em `ProductCard.tsx`:
- `loading="lazy"`, `decoding="async"`, `fetchpriority="low"` para os fora da viewport.
- Atributos `width`/`height` (CSS já controla, mas evita CLS).
- Featured (acima da dobra) recebe `fetchpriority="high"` e `loading="eager"`.
- Adicionar `srcset` simples se a imagem do Supabase for grande (opcional, ver tamanho atual).

### Mudança 4 — Cache mais agressivo
- `staleTime` global subir de **1 min → 5 min** para queries do cardápio público (raramente muda).
- `gcTime` (antes cacheTime) → **30 min** para manter dados ao voltar do checkout.
- Habilitar `placeholderData: keepPreviousData` no React Query para manter UI ao mudar período/categoria.

### Mudança 5 — Banner estável
- Sempre reservar altura no banner (`min-h-[160px] md:min-h-[224px]`) — placeholder colorido com cor primária enquanto imagem carrega.
- `<img>` do banner com `fetchpriority="high"` (é o LCP).

### Mudança 6 — Bundle do cardápio mais leve
- Verificar e remover imports síncronos pesados em rotas públicas (recharts, libs de admin não devem chegar no bundle do `/menu/`).
- `vite.config.ts`: adicionar `build.rollupOptions.output.manualChunks` separando `react-vendor`, `supabase`, `ui` para melhor cache HTTP entre páginas.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/pages/MenuLayout.tsx` | Buscar tudo em paralelo + passar via Outlet context |
| `src/pages/PublicMenu.tsx` | Consumir context, remover queries duplicadas, adicionar skeleton |
| `src/components/menu/ProductCard.tsx` | Atributos de otimização de imagem |
| `src/components/menu/MenuSkeleton.tsx` | **NOVO** — skeleton dedicado do cardápio |
| `src/App.tsx` | Suspense fallback null para rotas filhas do menu, ajustar `staleTime`/`gcTime` |
| `src/contexts/CartContext.tsx` | Prefetch de Checkout quando primeiro item entra no carrinho |
| `vite.config.ts` | manualChunks para melhor cache |

## O que NÃO muda
- Schema do banco, RLS, edge functions.
- Auth, admin, super admin, garçom, KDS.
- Layout visual, cores, animações do cardápio.

## Métricas esperadas (após)
- LCP mobile 4G: **~2.5s → ~1.2s**
- Requests no boot: **~5 → ~2**
- Tela de loading entre páginas: **eliminada** (transição direta com skeleton local)
- Voltar do checkout: **instantâneo** (cache de 30 min)

## Testes pós-implementação
1. Abrir `/menu/:slug/delivery` em rede 3G simulada → cardápio aparece sem tela de loading cheia.
2. Adicionar item → ir pro checkout → voltar → cardápio reaparece instantâneo.
3. Mobile DevTools → Network: confirmar 1 batch paralelo (restaurant+cats+products).
4. Lighthouse mobile no cardápio público → LCP < 2s, CLS < 0.05.
5. Aba Performance: confirmar ausência de flash de LoadingScreen entre rotas do menu.

