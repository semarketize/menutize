

## Fix: Preview do cardápio piscando sem carregar

### Causa raiz

O componente `MenuPreview` re-renderiza toda vez que o `AdminLayout` atualiza (notificações de pedidos via realtime, mudanças de estado do auth, etc.). Cada re-render recria o elemento `<iframe>`, que reinicia o carregamento da página inteira — causando o "piscar" infinito.

### Solução

1. **Extrair o iframe para um componente `React.memo`** que só re-renderiza se a URL mudar
2. **Estabilizar a URL com `useMemo`** para evitar recriação desnecessária
3. **Adicionar estado de loading no iframe** com skeleton enquanto carrega, e `onLoad` para mostrar quando pronto

### Mudanças em `src/pages/admin/MenuPreview.tsx`

- Criar `PreviewFrame = React.memo(({ url }) => ...)` com estado `loaded` + skeleton
- Usar `useMemo` para `deliveryUrl` e `mesaUrl`
- O iframe recebe `onLoad` para esconder o skeleton quando pronto

Arquivo único: `MenuPreview.tsx`.

