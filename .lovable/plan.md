

## Diagnóstico: Cardápio público mostrando "Restaurante não encontrado"

### Causa raiz

O hook `useResolvedRestaurant.ts` usa uma lista **explícita de colunas** no `select()`, ao invés de `select("*")`. Essa lista está desatualizada — falta a coluna `manually_opened` adicionada recentemente. 

Embora isso por si só não cause o erro "não encontrado" (a query ainda retornaria dados), o problema real é que qualquer divergência entre as colunas listadas e o tipo `Restaurant` pode gerar erros de tipagem ou comportamento inesperado. Além disso, se o restaurante estiver sendo acessado no ambiente de preview, pode haver questões com o proxy de fetch do iframe.

A solução é substituir a lista explícita de colunas por `select("*")`, alinhando com o padrão já usado no `useRestaurant.ts`.

### Alterações

**1. `src/hooks/useResolvedRestaurant.ts`**
- Substituir o `select(cols)` com a lista enorme de colunas por `select("*")`
- Remover a variável `cols` que não será mais necessária
- Manter toda a lógica de UUID vs slug e filtro `is_active`

### Resultado

O hook sempre retornará todas as colunas do restaurante (incluindo `manually_opened` e qualquer coluna futura), eliminando a necessidade de manutenção manual da lista de colunas.

