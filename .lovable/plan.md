

## Melhorar exibição de detalhes dos itens no carrinho e checkout

### Problema
As opções (ponto da carne, complementos, adicionais) aparecem como uma lista simples separada por vírgula, sem indicar a qual grupo pertencem. O usuário não consegue confirmar visualmente suas escolhas com clareza — tanto no carrinho lateral quanto no resumo do checkout.

### Solução
Agrupar as opções por `groupName` e exibi-las de forma estruturada, com o nome do grupo como label e os itens selecionados abaixo, incluindo preços individuais quando aplicável.

### Alterações

**1. `src/components/menu/CartSidebar.tsx`**
- Substituir a linha única `{item.options.map(o => o.name).join(", ")}` por uma lista agrupada por `groupName`
- Cada grupo aparece em sua própria linha: **"Ponto: Bem passado"**, **"Adicionais: Bacon (+R$ 3,00), Queijo (+R$ 2,00)"**
- Remover `truncate` para que todas as opções fiquem visíveis
- Mostrar observações sem truncar também

**2. `src/pages/Checkout.tsx`** (resumo colapsável, linhas ~388-405)
- Mesma lógica de agrupamento por `groupName`
- Cada grupo em linha separada com ícone sutil ou indentação
- Exibir preço do adicional ao lado do nome quando > 0

### Lógica de agrupamento (reutilizável)
```tsx
// Agrupa options por groupName
const grouped = item.options.reduce((acc, o) => {
  if (!acc[o.groupName]) acc[o.groupName] = [];
  acc[o.groupName].push(o);
  return acc;
}, {} as Record<string, CartItemOption[]>);

// Renderiza
{Object.entries(grouped).map(([group, opts]) => (
  <p key={group} className="text-xs text-gray-500">
    <span className="font-medium">{group}:</span>{" "}
    {opts.map(o => o.name + (o.price > 0 ? ` (+${fmt(o.price)})` : "")).join(", ")}
  </p>
))}
```

### Arquivos alterados
1. `src/components/menu/CartSidebar.tsx` — detalhes agrupados por grupo
2. `src/pages/Checkout.tsx` — resumo do pedido com opções agrupadas

