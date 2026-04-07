

## Otimização de Performance + Padronização de Fontes

### Diagnóstico de Performance

O dashboard faz **8 queries paralelas** ao banco toda vez que carrega, além de o `useRestaurant` ser chamado em cascata (AdminLayout, OrderNotificationContext, Dashboard). Cada hook depende de `restaurant?.id`, mas o restaurante precisa carregar primeiro — criando uma cascata de waterfall. Além disso, não há lazy loading das páginas.

### Problemas identificados

1. **Waterfall de queries**: `useRestaurant` carrega → depois `useDashboardStats` faz 8 queries separadas → `OrderNotificationContext` faz mais 1 query + subscription
2. **Sem lazy loading**: Todas as 20+ páginas são importadas no `App.tsx` de uma vez, aumentando o bundle inicial
3. **Dashboard faz queries individuais**: 8 `useQuery` separados quando poderiam ser consolidados em 2-3
4. **Fonte inconsistente**: O CSS importa Poppins via Google Fonts (render-blocking), mas o Tailwind config pode não estar alinhado

---

### Plano de Implementação

**1. Lazy loading de rotas (`src/App.tsx`)**
- Converter todos os imports de páginas para `React.lazy()` + `Suspense`
- Reduz o bundle inicial significativamente
- Apenas Dashboard e Auth carregam eager (mais usados)

**2. Consolidar queries do Dashboard (`src/hooks/useDashboardStats.ts`)**
- Agrupar as 8 queries em 2-3 queries consolidadas usando `Promise.all`
- Uma query para dados de hoje + ontem + mês (3 em 1)
- Uma query para pedidos recentes + chart data
- Reduz de 8 roundtrips para 2-3

**3. Cache do restaurante mais agressivo**
- Aumentar `staleTime` do `useRestaurant` para 5 minutos (dados que mudam raramente)
- O `QueryClient` global já tem `staleTime: 60s`, mas o restaurante pode ser maior

**4. Preload da fonte Poppins (`index.html` + `src/index.css`)**
- Adicionar `<link rel="preconnect">` e `<link rel="preload">` no `index.html` para eliminar render-blocking
- Garantir que o `font-display: swap` está ativo
- Padronizar no `tailwind.config.ts` a fonte Poppins como `fontFamily.sans`

**5. Padronizar fontes no Tailwind (`tailwind.config.ts`)**
- Definir `fontFamily: { sans: ['Poppins', ...defaultTheme.fontFamily.sans] }`
- Remover declarações `font-family` manuais do CSS
- Garantir consistência em todo o sistema

---

### Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/App.tsx` | Lazy imports + Suspense wrapper |
| `src/hooks/useDashboardStats.ts` | Consolidar 8 queries em 2-3 |
| `src/hooks/useRestaurant.ts` | Aumentar staleTime para 5min |
| `index.html` | Preconnect + preload da fonte |
| `src/index.css` | Limpar font-family redundante, font-display: swap |
| `tailwind.config.ts` | Padronizar fontFamily.sans com Poppins |

