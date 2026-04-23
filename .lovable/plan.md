
Objetivo: fazer com que todo usuário criado pelo Super Admin já nasça com acesso operacional ao painel, mas entre obrigatoriamente no fluxo correto de primeiro acesso: definir senha definitiva, concluir onboarding do restaurante e só então usar o painel sem cair em “acesso não liberado”.

1. Corrigir a causa raiz do “autenticado sem acesso”
- O estado `/auth?denied=1` indica que o login funcionou, mas o `AuthContext` não encontrou role compatível no `user_roles`.
- O fluxo precisa ser endurecido para garantir que o usuário criado pelo Super Admin receba a role `admin` de forma confiável antes de a criação ser considerada concluída.
- Revisar `supabase/functions/admin-users/index.ts` para tratar a criação como provisioning completo, não só criação no auth.

2. Tornar o provisioning do usuário realmente confiável
- Reestruturar a ação `create` da função `admin-users` para seguir esta ordem:
  - criar usuário autenticável
  - garantir `profiles`
  - garantir role `admin` em `user_roles`
  - gravar metadata `requires_password_setup: true`
- Se qualquer etapa pós-criação falhar, aplicar rollback compensatório do usuário recém-criado ou retornar erro explícito de provisioning incompleto.
- Isso evita o cenário atual de conta existir, conseguir logar, mas não ter acesso ao painel.

3. Validar e reforçar o contrato de acesso administrativo
- Conferir o uso de `has_role(auth.uid(), 'admin')` em todo o fluxo como regra oficial de liberação.
- Ajustar o frontend para tratar “sem role admin” como falha de provisionamento do usuário criado pelo Super Admin, não como fluxo normal esperado.
- Resultado esperado: usuário criado pelo Super Admin nunca deve parar em “conta autenticada, mas sem acesso liberado”.

4. Centralizar o fluxo de primeiro acesso como jornada oficial
- Manter a sequência:
  - login com senha temporária
  - `/reset-password?setup=1`
  - `/admin` com `Onboarding`
  - painel admin completo
- `src/contexts/AuthContext.tsx` continuará sendo a única fonte de verdade do estado:
  - `admin_requires_password_setup`
  - `admin_onboarding`
  - `admin_ready`
- Remover qualquer brecha em que o usuário criado pelo Super Admin possa cair em `authenticated_without_access`.

5. Ajustar o AuthContext para detectar provisioning inconsistente
- Em `src/contexts/AuthContext.tsx`, quando houver usuário autenticado mas sem role admin:
  - manter o destino atual de acesso negado para casos realmente sem permissão
  - porém diferenciar contas convidadas pelo Super Admin (`invited_by_super_admin`) para exibir estado/erro mais claro se o provisioning estiver incompleto
- Isso facilita diagnóstico e evita parecer que o sistema “simplesmente não funciona”.

6. Blindar o fluxo de redefinição de senha inicial
- Em `src/pages/ResetPassword.tsx`, após salvar a nova senha:
  - atualizar sessão
  - limpar `requires_password_setup`
  - forçar refresh do `accessState`
  - navegar para `/admin`
- O passo seguinte deve ser sempre o onboarding se ainda não houver restaurante.

7. Garantir que onboarding seja um estado válido do painel
- Em `src/components/AdminLayout.tsx`, manter:
  - `admin_requires_password_setup` -> `/reset-password?setup=1`
  - `admin_onboarding` -> renderizar `Onboarding`
  - `admin_ready` -> layout completo
- Admin sem restaurante não pode ser tratado como “sem acesso”; é configuração pendente.

8. Melhorar a gestão de usuários no Super Admin
- Em `src/pages/superadmin/SuperUsers.tsx` e `src/hooks/useSuperAdmin.ts`:
  - mostrar claramente se o usuário está com role `admin`
  - mostrar se está em “primeiro acesso”
  - opcionalmente sinalizar inconsistência quando a conta existe, mas não tem role esperada
- Isso permite identificar de imediato se o convite foi criado corretamente.

9. Melhorar a mensagem funcional para o usuário final
- Substituir o texto genérico “Sua conta está autenticada, mas ainda não possui acesso liberado ao painel” por algo mais acionável quando for um usuário convidado:
  - se for provisioning inconsistente: informar que a conta foi criada, mas a liberação do painel não terminou corretamente
  - para usuários realmente sem permissão: manter a mensagem de acesso não liberado
- Isso evita confundir problema técnico com regra de negócio.

10. Revisar a lógica da rota `/auth`
- Em `src/pages/Auth.tsx`, manter redirect automático apenas quando o `accessState` estiver totalmente resolvido.
- Se o usuário for admin convidado:
  - nunca permanecer em `/auth?denied=1`
  - deve seguir para senha inicial ou onboarding
- O estado `denied` deve ficar reservado a quem realmente não recebeu role administrativa.

11. Verificações após a refatoração
- Criar usuário pelo Super Admin.
- Confirmar no backend:
  - existe em autenticação
  - existe em `profiles`
  - existe role `admin` em `user_roles`
  - metadata `requires_password_setup = true`
- Testar:
  - login com senha temporária
  - redirecionamento para `/reset-password?setup=1`
  - troca de senha
  - entrada em `/admin` com onboarding
  - salvar restaurante com `owner_id = auth.uid()`
  - acesso final ao painel completo
- Testar também falhas:
  - role ausente
  - metadata ausente
  - usuário autenticado sem restaurante
  - refresh de página em cada etapa

12. Arquivos principais a revisar
- `supabase/functions/admin-users/index.ts`
- `src/contexts/AuthContext.tsx`
- `src/pages/Auth.tsx`
- `src/pages/ResetPassword.tsx`
- `src/components/AdminLayout.tsx`
- `src/hooks/useRestaurant.ts`
- `src/hooks/useSuperAdmin.ts`
- `src/pages/superadmin/SuperUsers.tsx`

Detalhes técnicos
- O problema atual não é “falta de onboarding”; é falta de liberação consistente da role `admin`.
- Sem `user_roles.role = 'admin'`, o `AuthContext` sempre cai em `authenticated_without_access`.
- A criação via Super Admin precisa ser tratada como provisioning atômico ou com rollback compensatório.
- O onboarding do restaurante deve continuar dependente de `restaurants.owner_id = auth.uid()`, mas isso só entra depois que a role admin já estiver garantida.

Resultado esperado
- Todo usuário criado pelo Super Admin terá acesso administrativo válido.
- No primeiro login, será obrigado a definir a própria senha.
- Em seguida, fará o onboarding do restaurante.
- Depois disso, usará o painel normalmente, sem cair em “acesso não liberado”.
