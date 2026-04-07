

## Correção Geral: Preview, Warnings de Console e Estabilidade

### Problemas Identificados

**1. Preview do cardápio piscando infinitamente**
O iframe carrega a rota pública `/menu/:slug/delivery`, que por sua vez carrega o `App` inteiro dentro do iframe — incluindo `AuthProvider`. O `AuthProvider.handleSession` define `setLoading(true)` a cada evento de sessão. Como o iframe compartilha cookies com a janela pai, eventos de auth disparam em ambos os contextos, causando ciclos de re-render no `AdminLayout` (que verifica `loading`) e recriando o iframe repetidamente.

**2. Warning "Function components cannot be given refs"**
O componente `Skeleton` (`src/components/ui/skeleton.tsx`) é uma function component simples sem `forwardRef`. Quando usado dentro de `SidebarMenuSkeleton` (sidebar.tsx) ou em componentes com `memo`, o React tenta passar ref e emite dezenas de warnings. O mesmo ocorre no `PreviewFrame` com `memo`.

**3. Sonner Toaster importa `next-themes`**
O `src/components/ui/sonner.tsx` faz `import { useTheme } from "next-themes"` — uma biblioteca que não existe no projeto Vite. Pode causar erros silenciosos ou falhas.

**4. AuthContext re-dispara loading em cascata**
`handleSession` chama `setLoading(true)` em todo evento de sessão (incluindo TOKEN_REFRESHED), forçando o `AdminLayout` a exibir "Carregando..." repetidamente.

---

### Plano de Correção

**1. `src/components/ui/skeleton.tsx` — Adicionar `forwardRef`**
Converter `Skeleton` para usar `React.forwardRef` para eliminar todos os warnings de ref.

**2. `src/components/ui/sonner.tsx` — Remover dependência de `next-themes`**
Substituir `useTheme` por tema fixo ("light") ou detectar via `matchMedia`. Elimina import inexistente.

**3. `src/contexts/AuthContext.tsx` — Não setar loading em refresh de token**
Modificar `handleSession` para só setar `loading=true` durante o bootstrap inicial, não em eventos subsequentes (TOKEN_REFRESHED, SIGNED_IN repetido). Isso evita que o `AdminLayout` pisque "Carregando..." a cada refresh de token.

Mudança: o `onAuthStateChange` recebe o `_event` — se for `TOKEN_REFRESHED`, não chamar `setLoading(true)`.

**4. `src/pages/admin/MenuPreview.tsx` — Estabilizar iframe**
O `PreviewFrame` com `memo` já existe, mas o problema real é que o componente pai (`MenuPreview`) re-renderiza quando `useRestaurant()` muda referência do objeto `restaurant`. Corrigir extraindo `slug` como string estável e garantindo que `useMemo` para as URLs dependa apenas de `slug` (string), não do objeto `restaurant`.

Além disso, adicionar `key={deliveryUrl}` ao `PreviewFrame` para que o iframe só seja recriado se a URL realmente mudar, e não por re-renders do pai.

---

### Arquivos Afetados

| Arquivo | Mudança |
|---|---|
| `src/components/ui/skeleton.tsx` | Adicionar `forwardRef` |
| `src/components/ui/sonner.tsx` | Remover `next-themes`, usar tema fixo |
| `src/contexts/AuthContext.tsx` | Não setar `loading=true` em `TOKEN_REFRESHED` |
| `src/pages/admin/MenuPreview.tsx` | Estabilizar referências de URL e key do iframe |

4 arquivos, correções cirúrgicas sem mudança de funcionalidade.

