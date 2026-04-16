

## Plano: remover colapso do menu lateral admin (desktop)

### Objetivo
Manter o sidebar admin sempre expandido em desktop, removendo o botão de colapsar. Em mobile, manter o comportamento atual (offcanvas via Sheet) para não quebrar a usabilidade em telas pequenas.

### Mudanças

**1. `src/components/AdminSidebar.tsx`**
- Remover `collapsible="icon"` do componente `<Sidebar>` (passa a ficar fixo em desktop, mas o `SidebarProvider` ainda usa Sheet em mobile automaticamente).
- Remover toda lógica `const collapsed = state === "collapsed"` e os ramos condicionais `{!collapsed && ...}` / `{collapsed && ...}` — sempre renderizar a versão expandida.
- Remover os wrappers `<Tooltip>` que só apareciam quando colapsado (renderizar direto o link).
- Remover import de `useSidebar` se não for mais usado.

**2. `src/components/AdminLayout.tsx`**
- Remover o `<SidebarTrigger />` do header em desktop (mantê-lo apenas em mobile, onde abre o Sheet).
- Condicional: `{isMobile && <SidebarTrigger />}`.

### Comportamento final
- **Desktop (≥768px):** sidebar fixo, sem botão de colapsar, sem ícone-only mode.
- **Mobile (<768px):** continua abrindo como Sheet via SidebarTrigger no header (necessário para acessar a navegação).

### Arquivos afetados
| Arquivo | Tipo |
|---|---|
| `src/components/AdminSidebar.tsx` | edit |
| `src/components/AdminLayout.tsx` | edit |

