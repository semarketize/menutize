

## URLs Amigáveis para Cardápios

### Problema
Atualmente as URLs do cardápio usam o UUID do restaurante: `/menu/53be36a9-b2ca-40be-94e9-72a60abf6e5a/delivery`. O ideal seria algo como `/menu/pizzaria-do-joao/delivery`.

### Plano

**1. Adicionar coluna `slug` na tabela `restaurants`**

Migration SQL:
```sql
ALTER TABLE public.restaurants ADD COLUMN slug text UNIQUE;

-- Gerar slugs para restaurantes existentes baseado no nome
UPDATE public.restaurants 
SET slug = LOWER(
  REGEXP_REPLACE(
    REGEXP_REPLACE(
      TRANSLATE(name, 'áàãâéèêíìóòõôúùüçÁÀÃÂÉÈÊÍÌÓÒÕÔÚÙÜÇ', 'aaaaeeeiiooooouuucAAAAEEEIIOOOOUUUC'),
      '[^a-zA-Z0-9\s-]', '', 'g'
    ),
    '\s+', '-', 'g'
  )
) || '-' || LEFT(id::text, 4);

ALTER TABLE public.restaurants ALTER COLUMN slug SET NOT NULL;
```

O sufixo com 4 chars do ID garante unicidade mesmo com nomes iguais.

**2. Atualizar rotas no `App.tsx`**

Trocar `:restaurantId` por `:slugOrId` em todas as rotas públicas.

**3. Criar hook `useRestaurantBySlug`**

Query que busca o restaurante por slug OU por UUID (para retrocompatibilidade):
```ts
const { data } = useQuery({
  queryKey: ["public-restaurant", slugOrId],
  queryFn: async () => {
    // Tenta por UUID primeiro, senão busca por slug
    const isUUID = /^[0-9a-f-]{36}$/.test(slugOrId);
    const query = isUUID 
      ? supabase.from("restaurants").select("*").eq("id", slugOrId)
      : supabase.from("restaurants").select("*").eq("slug", slugOrId);
    // ...
  }
});
```

**4. Atualizar 6 páginas que usam `restaurantId`**

- `MenuLayout.tsx` — resolve slug→id e passa o ID real ao CartProvider
- `PublicMenu.tsx` — usa o restaurant já resolvido
- `Checkout.tsx` — usa slug nas URLs de navegação
- `OrderTracking.tsx` — idem
- `ReviewPage.tsx` — idem
- `WaiterPublic.tsx` — idem

**5. Gerar slug automaticamente no cadastro**

No `useRestaurant.ts`, ao criar/atualizar restaurante, gerar o slug a partir do nome.

**6. Atualizar geração de QR Codes e links de preview**

Onde o sistema gera URLs do cardápio (QR codes, preview), usar o slug ao invés do UUID.

### Retrocompatibilidade

URLs antigas com UUID continuarão funcionando — o hook detecta se é UUID ou slug e busca adequadamente. Nenhum link existente quebra.

### Arquivos modificados
| Arquivo | Mudança |
|---|---|
| Migration SQL | Coluna `slug` + geração para dados existentes |
| `src/App.tsx` | Param `:slugOrId` nas rotas |
| `src/pages/MenuLayout.tsx` | Resolver slug → restaurant ID |
| `src/pages/PublicMenu.tsx` | Usar restaurant resolvido |
| `src/pages/Checkout.tsx` | Navegação com slug |
| `src/pages/OrderTracking.tsx` | Navegação com slug |
| `src/pages/ReviewPage.tsx` | Navegação com slug |
| `src/pages/WaiterPublic.tsx` | Busca por slug |
| `src/hooks/useRestaurant.ts` | Gerar slug no save |
| `src/pages/admin/TableQRCodes.tsx` | URLs com slug |
| `src/pages/admin/MenuPreview.tsx` | URLs com slug |

