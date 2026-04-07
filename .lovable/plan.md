

## Corrigir logo atrás do banner

### Problema
A logo usa `margin-top` negativo (`-mt-10`) para sobrepor o banner, mas não tem `z-index`, ficando atrás dele.

### Mudança

**`src/pages/PublicMenu.tsx`** — Linha 203: adicionar `relative z-10` ao container do header do restaurante para que a logo fique acima do banner.

```tsx
// De:
<div className="max-w-4xl mx-auto px-4 flex items-start gap-4">

// Para:
<div className="max-w-4xl mx-auto px-4 flex items-start gap-4 relative z-10">
```

1 linha alterada.

