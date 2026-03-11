
## Diagnóstico

Dois problemas identificados:

1. **ImageUpload**: Erros de upload são silenciados (`console.error` apenas). Se a compressão travar ou o storage retornar erro RLS, o usuário não vê nada. A lib `browser-image-compression` com `useWebWorker: true` pode travar em alguns navegadores.

2. **Produto não salva**: O `upsertProduct` no hook `useProducts` faz `.insert()` sem `.select()`, e o `onSubmit` do `ProductDialog` chama `await onSave(...)` seguido de `onOpenChange(false)`. Se a mutação falhar, o erro é capturado pelo React Query mas o dialog pode ficar em estado inconsistente. Também não há feedback visual claro de erro no dialog.

## Plano de correção

### 1. Corrigir ImageUpload (`src/components/ImageUpload.tsx`)
- Adicionar `import { useToast }` para mostrar erros ao usuário
- Desabilitar `useWebWorker` (causa travamento em alguns navegadores preview)
- Adicionar toast de erro quando upload falha
- Adicionar toast de sucesso quando upload completa

### 2. Melhorar mutação de produtos (`src/hooks/useProducts.ts`)
- Adicionar `.select()` após `.insert()` e `.update()` para garantir que a operação retorna dados
- Garantir que erros são propagados corretamente

### 3. Melhorar feedback no ProductDialog (`src/components/admin/ProductDialog.tsx`)
- Envolver `onSubmit` em try/catch com toast de erro
- Só fechar dialog se salvar com sucesso (mover `onOpenChange(false)` para dentro do try)
