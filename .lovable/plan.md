

## Corrigir posicionamento do modal de produto

### Problema
O `DialogContent` tem classes de posicionamento customizadas (`inset-auto bottom-0 left-0 right-0`) que conflitam com as classes padrão do componente Dialog (`left-[50%] top-[50%] translate-x-[-50%] translate-y-[-50%]`). Isso causa desalinhamento, especialmente no mobile, prejudicando a usabilidade.

### Solução
Simplificar o posicionamento: no mobile, usar o modal como bottom-sheet ocupando a tela toda; no desktop, centralizado normalmente. A chave é sobrescrever corretamente **todas** as propriedades de posicionamento do Dialog base.

### Mudança em `src/components/menu/ProductModal.tsx`

Linha 104 — substituir as classes do `DialogContent`:

```tsx
// De:
className="w-full sm:w-[95vw] max-w-2xl max-h-[100dvh] sm:max-h-[90vh] h-full sm:h-auto p-0 overflow-hidden inset-auto bottom-0 left-0 right-0 sm:left-[50%] sm:top-[50%] sm:translate-x-[-50%] sm:translate-y-[-50%] sm:bottom-auto sm:right-auto rounded-t-2xl sm:rounded-lg flex flex-col"

// Para:
className="w-full sm:w-[95vw] max-w-2xl max-h-[100dvh] sm:max-h-[90vh] h-full sm:h-auto p-0 overflow-hidden fixed top-auto bottom-0 left-0 right-0 translate-x-0 translate-y-0 sm:top-[50%] sm:left-[50%] sm:right-auto sm:bottom-auto sm:translate-x-[-50%] sm:translate-y-[-50%] rounded-t-2xl sm:rounded-lg flex flex-col"
```

Isso garante que no mobile o modal fique ancorado ao fundo da tela (bottom-sheet) com scroll interno, e no desktop fique centralizado. O footer com botão "Adicionar ao Carrinho" permanece sempre visível.

