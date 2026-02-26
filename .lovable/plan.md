
Objetivo: corrigir fluxo de autenticação para entrar direto no painel admin após login e manter sessão ativa até logout.

Passos de implementação:

1) Corrigir corrida de estado de autenticação/role
- Arquivo: `src/contexts/AuthContext.tsx`
- Centralizar atualização de sessão em uma função assíncrona única (session/user/isAdmin).
- Remover `setTimeout(() => checkAdmin(...), 0)`.
- Só finalizar `loading=false` depois de concluir `checkAdmin`.
- Tratar erro de `has_role` sem quebrar sessão (fallback `isAdmin=false`).
- Evitar chamadas duplicadas desnecessárias de `has_role` no bootstrap de sessão.

2) Ajustar redirecionamento na tela de login
- Arquivo: `src/pages/Auth.tsx`
- Consumir `user`, `isAdmin` e `loading` do contexto.
- Adicionar `useEffect` para auto-redirecionar:
  - usuário autenticado + admin => `/admin`
  - usuário autenticado sem admin => `/`
- No submit de login, remover navegação imediata e deixar o redirecionamento depender do estado real do contexto (após role carregada).

3) Evitar forçar usuário logado a passar pela tela de login
- Arquivo: `src/pages/Index.tsx`
- Alterar botão “Painel Admin” para `to="/admin"` (em vez de `/auth`), deixando a proteção de rota decidir:
  - não logado => vai para `/auth`
  - logado admin => entra direto no painel

4) Manter sessão estável entre navegações/refresh
- Arquivo: `src/contexts/AuthContext.tsx`
- Preservar fluxo com sessão persistente já existente (storage + auto refresh), garantindo que o estado não seja sobrescrito durante checagem de role.
- Garantir que refresh em `/admin` não redirecione para `/` por `isAdmin` temporariamente falso.

5) Validação end-to-end (critério de aceite)
- Login válido deve abrir `/admin` diretamente na primeira tentativa.
- Refresh em `/admin` deve manter usuário logado.
- Clicar “Painel Admin” já autenticado deve abrir `/admin` sem novo login.
- Logout deve invalidar acesso e redirecionar corretamente para `/auth`.
- Usuário sem role admin não deve acessar `/admin`.

Detalhes técnicos (resumo):
- Não requer migração de banco.
- Foco em frontend auth state machine + guards de rota.
- Arquivos impactados: `AuthContext.tsx`, `Auth.tsx`, `Index.tsx` (e ajuste mínimo em `AdminLayout.tsx` apenas se necessário para harmonizar guard).
