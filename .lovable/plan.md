
Objetivo: eliminar de vez o loop entre `/`, `/auth` e `/admin`, remover a dependência da home atual e reconstruir o fluxo de acesso para que o sistema sempre resolva o destino correto antes de navegar.

1. Corrigir a causa raiz no estado de autenticação
- Refatorar `src/contexts/AuthContext.tsx` para separar claramente:
  - sessão restaurada
  - acesso resolvido
  - estado transitório de troca de usuário
- Hoje o bug principal é que, ao fazer login, o `user` muda antes de `accessState` ser recalculado. Nesse intervalo, o app reaproveita um estado velho (`anonymous` ou `authenticated_without_access`) e manda o usuário para o destino errado.
- A correção será:
  - ao detectar mudança de `user.id`, resetar imediatamente o acesso para `resolving`
  - subir `loading = true`
  - limpar flags derivadas (`isAdmin`, `isSuperAdmin`, `hasRestaurant`) até a nova resolução terminar
  - só liberar navegação depois que roles + restaurante forem resolvidos

2. Tratar eventos de auth sem derrubar a UI
- Manter o padrão seguro de escutar `onAuthStateChange` antes de `getSession()`.
- Não fazer navegação imediata dentro do callback de auth.
- Diferenciar:
  - troca real de usuário/sessão -> recomeça resolução completa
  - refresh/background auth event do mesmo usuário -> não desmonta a interface inteira
- Isso preserva a estabilidade do preview e remove o “pisca-pisca”.

3. Remover a home atual da equação principal
- Substituir `src/pages/Index.tsx` por uma rota de acesso, não por uma landing page com botão.
- Como você pediu, a página inicial deixará de ser um intermediário do fluxo.
- Novo comportamento da rota `/`:
  - `anonymous` -> redireciona para `/auth`
  - `admin_requires_password_setup` -> `/reset-password?setup=1`
  - `admin_onboarding` e `admin_ready` -> `/admin`
  - `super_admin` -> `/superadmin`
  - `authenticated_without_access` -> tela/rota de acesso negado ou volta controlada para `/auth`
- Se depois você quiser uma landing institucional, ela pode voltar em outra rota separada, sem interferir no login.

4. Centralizar toda a decisão de destino em um único guard
- Evoluir `src/lib/access-state.ts` para virar a fonte única de verdade do roteamento.
- Em vez de cada página decidir para onde mandar o usuário, criar uma regra compartilhada usada por:
  - `/`
  - `/auth`
  - `/admin`
  - `/superadmin`
  - `/reset-password`
- Isso evita divergência entre botão, home, tela de login e layouts protegidos.

5. Parar de depender de redirects renderizados no meio da árvore
- Revisar `src/pages/Auth.tsx`, `src/components/AdminLayout.tsx` e `src/components/SuperAdminLayout.tsx`.
- Trocar o padrão atual de múltiplos `return <Navigate ... />` espalhados por um guard mais estável:
  - enquanto o acesso estiver resolvendo -> loader consistente
  - quando o destino for conhecido -> navegação controlada
  - quando o estado for válido para renderização -> render normal
- Isso reduz tela vazia, remount desnecessário e os sintomas visuais de “sumiu a logo e nada aconteceu”.

6. Reconstruir o acesso ao painel admin como fluxo oficial
- `src/components/AdminLayout.tsx` passará a aceitar explicitamente estes estados:
  - `admin_requires_password_setup` -> envia para `/reset-password?setup=1`
  - `admin_onboarding` -> renderiza `Onboarding`
  - `admin_ready` -> renderiza painel completo
  - qualquer outro -> bloqueia acesso de forma previsível
- Admin sem restaurante não será mais tratado como erro ou ausência de acesso, e sim como onboarding pendente.

7. Ajustar o login para nunca usar estado velho
- Revisar `src/pages/Auth.tsx` para que, após login:
  - não use destino baseado em `accessState` antigo
  - espere o `accessState` resolvido
  - só então encaminhe o usuário
- Resultado esperado para usuário novo criado pelo super admin:
  - login com senha temporária
  - vai para definir senha
  - depois onboarding
  - depois painel

8. Revisar o fluxo de definição de senha inicial
- Ajustar `src/pages/ResetPassword.tsx` para funcionar como etapa obrigatória e estável do primeiro acesso.
- Após salvar a senha:
  - atualizar sessão
  - forçar revalidação do acesso
  - navegar diretamente para `/admin`
- Assim o onboarding aparece logo em seguida, sem depender da home.

9. Blindar a resolução do restaurante
- Revisar `src/hooks/useRestaurant.ts` para manter a regra:
  - só consulta com auth pronta
  - `restaurant = null` para admin é onboarding, não erro
  - após salvar o onboarding, sincroniza imediatamente o estado de acesso
- Isso fecha o buraco onde o restaurante já foi criado, mas a UI ainda age como se não existisse.

10. Revalidar o provisioning do usuário criado pelo Super Admin
- Revisar `supabase/functions/admin-users/index.ts` para confirmar e endurecer o contrato:
  - cria `profiles`
  - garante role `admin` em `user_roles`
  - define `requires_password_setup: true`
- O fluxo de criação precisa continuar coerente com o frontend refatorado.

11. Corrigir o ponto de entrada que hoje “parece clicar e não faz nada”
- Como a home deixará de ser intermediária, o problema do botão “Painel Admin” desaparece por desenho.
- Se houver algum CTA restante com roteamento, ele deve usar navegação determinística após estado resolvido, sem depender de um `target` calculado com estado ainda incompleto.

12. Tratar o caso “usuário autenticado sem acesso”
- Hoje esse caso cai em `/`, que é justamente a rota problemática.
- Após a refatoração, esse estado deve ir para um destino explícito:
  - `/auth` com mensagem de acesso não liberado, ou
  - uma rota dedicada de “sem permissão”
- Isso impede loops silenciosos.

13. Verificação final
- Testar estes cenários:
  - visitante abre `/` -> vai para `/auth`
  - admin recém-criado faz login -> vai para `/reset-password?setup=1`
  - após definir senha -> entra em `/admin` com onboarding
  - após concluir onboarding -> entra no painel completo
  - admin já configurado abre `/admin` ou `/` -> entra direto no painel
  - super admin abre `/` -> entra em `/superadmin`
  - usuário sem permissão -> vê destino de acesso negado, sem voltar para a home
  - refresh em `/admin`, `/auth`, `/reset-password` e `/superadmin` sem flicker nem bounce indevido

Detalhes técnicos
- Arquivos principais:
  - `src/contexts/AuthContext.tsx`
  - `src/lib/access-state.ts`
  - `src/pages/Index.tsx`
  - `src/pages/Auth.tsx`
  - `src/components/AdminLayout.tsx`
  - `src/components/SuperAdminLayout.tsx`
  - `src/pages/ResetPassword.tsx`
  - `src/hooks/useRestaurant.ts`
  - `supabase/functions/admin-users/index.ts`
- Decisão estrutural:
  - a rota `/` deixa de ser landing operacional e vira gateway de acesso
  - o destino `authenticated_without_access` não deve mais voltar para `/`
  - toda navegação passa a depender de estado resolvido, nunca de estado antigo
