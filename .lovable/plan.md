

## Corrigir layout do bloco Logo + Restaurante na Sidebar

### Problema
O nome do restaurante e o status (Aberto/Fechado) estão colados na logo "menutize", sem separação visual clara. Ambos compartilham o mesmo `SidebarGroup` e o `SidebarGroupLabel` que contém a logo tem padding insuficiente, fazendo tudo parecer um bloco único e desorganizado.

### Solução

Separar visualmente a logo do bloco de informações do restaurante, adicionando espaçamento e um card sutil para o restaurante.

**Mudanças em `src/components/AdminSidebar.tsx` (linhas 125-161):**

1. Aumentar o padding inferior da logo (`pb-4` ao invés de `pb-2`)
2. Envolver o bloco do restaurante em um container com background sutil (`bg-sidebar-accent/40 rounded-lg p-2.5`) para criar separação visual
3. Adicionar um `Separator` entre a logo e o bloco do restaurante
4. Resultado visual:

```text
┌─────────────────┐
│  menutize (logo) │
│─────────────────│
│ ┌─────────────┐ │
│ │ P  Pizzaria  │ │
│ │    • Aberto  │ │
│ └─────────────┘ │
│─────────────────│
│ PRINCIPAL       │
│   Dashboard     │
```

Arquivo unico: `AdminSidebar.tsx`, ~10 linhas alteradas no bloco de logo/restaurante.

