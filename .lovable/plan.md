

## Fix: Preview iframe flickering — causa raiz definitiva

### Problema

O iframe carrega o app completo (mesma origem), incluindo seu próprio `AuthProvider`. Os dois clientes Supabase (pai e iframe) compartilham o **mesmo localStorage**. Quando qualquer um deles faz token refresh ou emite um evento de sessão, o outro recebe via `storage` event → `onAuthStateChange`.

O problema específico: após o bootstrap inicial, eventos `SIGNED_IN` (não apenas `TOKEN_REFRESHED`) ainda chamam `handleSession(session, false)` → `setLoading(true)` → `AdminLayout` desmonta → iframe destruído → iframe recria → ciclo infinito.

A correção anterior só tratava `TOKEN_REFRESHED` como background, mas `SIGNED_IN` também é disparado pelo cross-talk entre pai e iframe.

### Correção

**`src/contexts/AuthContext.tsx`** — Uma única mudança: após o bootstrap inicial (`initializedRef.current = true`), **todos** os eventos subsequentes são tratados como background (nunca mais `setLoading(true)`).

```typescript
// Linha 64: mudar de
const isBackground = event === "TOKEN_REFRESHED";
// Para
const isBackground = true; // after bootstrap, never show loading spinner
```

Isso é seguro porque:
- O loading inicial já é tratado no `getSession().then(...)` (linha 70)
- Sign-in/sign-out explícitos navegam para outras rotas, não dependem do loading spinner
- O estado `user`/`session`/`isAdmin` ainda é atualizado normalmente

### Arquivo afetado

| Arquivo | Mudança |
|---|---|
| `src/contexts/AuthContext.tsx` | Linha 64: tratar todos eventos pós-bootstrap como background |

1 linha alterada. Elimina o ciclo de remount do iframe.

