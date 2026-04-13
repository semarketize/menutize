

## Corrigir "Restaurante não encontrado" no cardápio público

### Causa raiz

O hook `useResolvedRestaurant.ts` consulta uma view chamada `restaurants_public`, mas **essa view não existe no banco de dados**. Toda query retorna erro, resultando em "Restaurante não encontrado" em todas as rotas públicas.

### Solução

Alterar `useResolvedRestaurant.ts` para consultar diretamente a tabela `restaurants` em vez da view inexistente. A tabela já tem uma política RLS que permite SELECT público para restaurantes ativos (`is_active = true`), então não há risco de segurança — o filtro `eq("is_active", true)` já está na query.

### Alteração

| Arquivo | Ação |
|---|---|
| `src/hooks/useResolvedRestaurant.ts` | Trocar `"restaurants_public" as any` por `"restaurants"` |

Uma linha de código. Zero impacto em segurança (RLS já protege). Resolve o problema em todos os ambientes (Lovable preview e Vercel).

