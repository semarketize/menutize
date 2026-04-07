

## Mover bloco do restaurante para abaixo do separador + scroll na sidebar

### Mudança

No `AdminSidebar.tsx`, mover o bloco de nome/status do restaurante (linhas 133-157) para **depois** do `Separator` (linha 159-161), e fora do `SidebarGroup` da logo. Isso cria separação visual clara entre a marca e os dados do restaurante.

### Implementação — `src/components/AdminSidebar.tsx` (linhas 125-162)

Reorganizar para:

```text
┌─────────────────┐
│  menutize (logo) │
│─────────────────│  ← Separator
│ ┌─────────────┐ │
│ │ P  Pizzaria  │ │  ← Agora abaixo do divisor
│ │    • Aberto  │ │
│ └─────────────┘ │
│─────────────────│
│ PRINCIPAL       │
│   Dashboard     │
```

Estrutura:
1. `SidebarGroup` da logo: apenas logo + separator
2. Bloco do restaurante como item separado abaixo do separator, com `px-3 pt-1 pb-2`
3. O `SidebarContent` já tem `overflow-auto` nativo, garantindo scroll se o conteúdo exceder a altura — nenhuma mudança extra necessária para scroll

Arquivo único: `AdminSidebar.tsx`, ~15 linhas reordenadas.

