## Implementar Combos, Variações com Imagens e Personalização Completa de Produtos

### Visão Geral

Criar um sistema completo de personalização de produtos que conecte o cadastro admin ao cardápio público: opções com imagens, combos montáveis, e uma UX intuitiva no modal de detalhes.

---

### 1. Atualizar schema de opções para suportar imagens e descrições

**Arquivo: `src/components/admin/ProductDialog.tsx**`

Atualizar o `optionSchema` para incluir `image_url` e `description`:

```ts
const optionSchema = z.object({
  name: z.string().min(1),
  price: z.coerce.number().min(0),
  image_url: z.string().nullable().optional(),
  description: z.string().optional(),
});
```

Atualizar o `OptionsList` sub-component para incluir:

- Campo de upload de imagem (mini `ImageUpload` com aspect ratio 1/1 e tamanho compacto)
- Campo de descrição opcional
- Layout reorganizado em cards individuais por opção em vez de linhas simples

### 2. Implementar gestão de combos no admin

**Arquivo: `src/components/admin/ProductDialog.tsx**`

Quando `is_combo` está ativo, mostrar uma nova aba "Combo" (ou seção dentro de "Opções"):

- Gerenciar `combo_groups` com `useFieldArray`
- Cada combo group tem: `name`, `min`, `max`, `product_ids[]`
- Mostrar lista de produtos do restaurante para seleção (checkbox list filtrada por categoria)
- Schema do combo group:

```ts
const comboGroupSchema = z.object({
  name: z.string().min(1),
  min: z.coerce.number().min(1),
  max: z.coerce.number().min(1),
  product_ids: z.array(z.string()).min(1),
});
```

- Salvar `combo_groups` no campo JSONB do produto

### 3. Atualizar o modal público (`ProductModal`) para exibir opções com imagens

**Arquivo: `src/components/menu/ProductModal.tsx**`

Atualizar a interface `OptionGroup` para incluir `image_url` e `description`:

```ts
interface OptionGroup {
  name: string;
  type: "single" | "multiple" | "add_ons";
  required: boolean;
  min?: number;
  max?: number;
  options: { name: string; price: number; image_url?: string; description?: string }[];
}
```

Redesenhar os cards de opção para:

- Mostrar thumbnail da opção (se `image_url` existir) à esquerda, com 40x40px rounded
- Nome e descrição ao centro
- Preço à direita
- Manter o radio/checkbox conforme o tipo do grupo
- Visual: cards com bordas arredondadas, seleção com borda laranja e fundo sutil

### 4. Implementar lógica de combo no modal público

**Arquivo: `src/components/menu/ProductModal.tsx**`

Quando `product.is_combo` e `combo_groups` existem:

- Buscar os produtos referenciados pelos `product_ids` de cada combo group (query via Supabase ou passar como prop)
- Renderizar cada combo group como uma seção com título, min/max e cards de produto selecionáveis
- Cada card mostra imagem, nome e preço do produto
- Seleção respeita min/max do grupo
- O preço do combo pode ser fixo (preço base) ou somar os preços dos itens selecionados (usar preço base como referência)
- Adicionar ao carrinho com os itens do combo como `options` do `CartItem`

Obs. O Adicional pode ser apenas para montar o pedido e ter ou não acréscimo de preço ao pedido... isso também deve ser pensado e organizado.

Criar hook auxiliar ou busca inline:

```ts
// Buscar produtos dos combo groups
const comboProductIds = comboGroups.flatMap(g => g.product_ids);
const { data: comboProducts } = useQuery({
  queryKey: ["combo-products", comboProductIds],
  queryFn: async () => {
    const { data } = await supabase.from("products").select("id, name, price, image_url").in("id", comboProductIds);
    return data || [];
  },
  enabled: comboProductIds.length > 0,
});
```

### 5. Atualizar o `OptionsList` no admin com UI melhorada

**Arquivo: `src/components/admin/ProductDialog.tsx**`

Redesenhar cada opção como um card compacto:

```
┌─────────────────────────────────────────┐
│ [📷 Upload]  Nome: ______  Preço: ___  🗑 │
│              Descrição: ____________      │
└─────────────────────────────────────────┘
```

- Upload de imagem compacto (48x48px, clicável)
- Campos de nome e preço na mesma linha
- Descrição abaixo (textarea curto, opcional)
- Botão de remover no canto

### 6. Atualizar tipos compartilhados

**Arquivo: `src/hooks/useProducts.ts**`

Atualizar a interface `OptionGroup` e `ComboGroup` para refletir os novos campos:

```ts
export interface OptionGroup {
  name: string;
  type: "single" | "multiple" | "add_ons";
  required: boolean;
  min?: number;
  max?: number;
  options: { name: string; price: number; image_url?: string | null; description?: string }[];
}

export interface ComboGroup {
  name: string;
  min: number;
  max: number;
  product_ids: string[];
}
```

### 7. Salvar combo_groups no submit do ProductDialog

Atualizar `onSubmit` para incluir `combo_groups` no payload quando `is_combo` está ativo.

### 8. Atualizar `CartContext` e `Checkout` para combos

**Arquivo: `src/contexts/CartContext.tsx**`

Adicionar campo `comboItems` ao `CartItem`:

```ts
export interface CartItem {
  // ... existentes
  comboItems?: { productId: string; name: string; groupName: string }[];
}
```

Mostrar itens do combo no resumo do carrinho e no checkout.

---

### Resumo de arquivos alterados

1. `src/components/admin/ProductDialog.tsx` — Opções com imagem/descrição + gestão de combos
2. `src/components/menu/ProductModal.tsx` — Exibição de opções com imagens + lógica de combos
3. `src/hooks/useProducts.ts` — Tipos atualizados
4. `src/contexts/CartContext.tsx` — Suporte a combo items
5. `src/components/menu/CartSidebar.tsx` — Exibir combo items no resumo
6. `src/pages/Checkout.tsx` — Exibir combo items no pedido