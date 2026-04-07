

## Correção: Quadrado cinza transparente no Dashboard

### Causa raiz

Na linha 91-92 do `Dashboard.tsx`, cada card de resumo tem um `<div className="absolute inset-0 ...">` para criar um gradiente decorativo. Porém, o componente `Card` não tem `position: relative`, então esse div absoluto "escapa" do card e se posiciona em relação ao ancestral posicionado mais próximo — criando aquele retângulo cinza transparente que cobre parte da tela.

### Correção

Adicionar `relative` à classe do `Card` na linha 91 para que o gradiente absoluto fique contido dentro do card:

**`src/pages/admin/Dashboard.tsx` — linha 91:**
```
// De:
<Card key={card.title} className="admin-card border-border/40 overflow-hidden"

// Para:
<Card key={card.title} className="admin-card border-border/40 overflow-hidden relative"
```

Uma única palavra resolve o problema.

