

## Plano: Corrigir Telas de Carregamento e Inconsistências Visuais

### Problema Principal

A tela "feia" que aparece é o **fallback HTML estático** dentro do `index.html` (linhas 33-40). Ele exibe o conteúdo antes do React carregar, mas a imagem do logo usa um caminho de build do Vite (`/assets/logo-menutize-BKhTAw9f.png`) que não funciona no dev e pode mudar entre builds — resultando na imagem quebrada visível no screenshot.

Além disso, existem **múltiplas telas de loading inconsistentes** espalhadas pelo app:

1. **index.html fallback** — HTML estático com imagem quebrada (o que o usuário viu)
2. **PageLoader (Suspense)** — Skeletons genéricos sem branding
3. **AdminLayout loading** — Texto simples "Carregando..." pulsante
4. **SuperAdminLayout** — Provavelmente o mesmo padrão

### Solução

**1. Corrigir o fallback do index.html**
- Remover a referência à imagem com hash do Vite
- Usar texto estilizado "Menutize" ou um spinner CSS puro como placeholder
- Manter leve (sem JS, sem imagens externas)

**2. Criar componente `LoadingScreen` unificado**
- Novo componente `src/components/LoadingScreen.tsx`
- Logo real do app (importado de `@/assets/logo-menutize.png`)
- Spinner sutil animado com CSS (pulse ou spin)
- Texto opcional contextual ("Carregando cardápio...", "Verificando acesso...")
- Visual consistente com a identidade do Menutize

**3. Substituir todos os loading states**
- `PageLoader` no `App.tsx` (Suspense fallback) → usar `LoadingScreen`
- `AdminLayout` loading → usar `LoadingScreen` com mensagem contextual
- `SuperAdminLayout` loading → usar `LoadingScreen`
- Qualquer outro componente com loading inline

### Arquivos Afetados

| Arquivo | Alteração |
|---------|-----------|
| `index.html` | Corrigir fallback: remover img quebrada, usar texto/spinner CSS |
| `src/components/LoadingScreen.tsx` | **Novo** — componente de loading reutilizável com branding |
| `src/App.tsx` | Substituir `PageLoader` por `LoadingScreen` |
| `src/components/AdminLayout.tsx` | Substituir loading inline por `LoadingScreen` |
| `src/components/SuperAdminLayout.tsx` | Substituir loading inline por `LoadingScreen` |

### Resultado Esperado
Qualquer tela de carregamento mostrará o logo do Menutize com um spinner elegante, mantendo uma experiência visual agradável e consistente em todo o sistema.

