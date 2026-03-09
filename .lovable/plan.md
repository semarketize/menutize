

## Diagnóstico: Carregamento Infinito nas Páginas Admin

Após analisar o código, dados do banco e logs, identifiquei que os dados existem corretamente (restaurante, role admin, RLS permissiva). O problema provável é uma **race condition na inicialização da autenticação** -- as queries do Supabase podem disparar antes do token estar completamente disponível no client, retornando resultados vazios que são cacheados pelo React Query. Além disso, não há tratamento de erro visível -- se uma query falha, o spinner continua infinitamente.

## Plano de Correção

### 1. Garantir que queries só disparem quando auth estiver pronta

**`src/contexts/AuthContext.tsx`**: Expor `loading` no contexto (já existe).

**`src/hooks/useRestaurant.ts`**: Alterar `enabled` para `!!user && !loading`, usando `loading` do AuthContext. Isso garante que o token esteja disponível no client Supabase antes de qualquer query.

### 2. Adicionar tratamento de erro nas páginas admin

**`src/pages/admin/Dashboard.tsx`**, **`Categories.tsx`**, **`Products.tsx`**: Adicionar verificação de erro das queries. Se `isError`, mostrar mensagem com botão "Tentar novamente" ao invés de spinner infinito.

### 3. Configurar retry e staleTime no QueryClient

**`src/App.tsx`**: Configurar o `QueryClient` com defaults mais robustos:
- `retry: 2` (ao invés do padrão 3)
- `staleTime: 1000 * 60` (1 minuto, evita refetches desnecessários)
- `refetchOnWindowFocus: false` para admin

### 4. Adicionar timeout visual no spinner

**`src/hooks/useRestaurant.ts`**: Retornar `isError` e `error` para as páginas consumidoras. Se a query falhar, as páginas mostram mensagem ao invés de spinner eterno.

### Arquivos impactados:
- `src/hooks/useRestaurant.ts` -- adicionar `loading` check no `enabled`, expor error state
- `src/hooks/useCategories.ts` -- expor error state  
- `src/hooks/useProducts.ts` -- expor error state
- `src/hooks/useDashboardStats.ts` -- expor error state
- `src/pages/admin/Dashboard.tsx` -- tratar erro
- `src/pages/admin/Categories.tsx` -- tratar erro
- `src/pages/admin/Products.tsx` -- tratar erro
- `src/pages/admin/MenuPreview.tsx` -- tratar erro
- `src/App.tsx` -- QueryClient defaults

Sem migrations necessárias.

