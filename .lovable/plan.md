
Objetivo: corrigir o fluxo de usuários criados pelo Super Admin para que eles consigam entrar no painel corretamente, definir a própria senha no primeiro acesso e seguir para o onboarding do restaurante, sem cair na home nem ficar presos no pisca-pisca entre rotas.

1. Corrigir a causa raiz do bloqueio de acesso
- Hoje o usuário criado pelo Super Admin entra autenticado, mas não recebe automaticamente o contexto necessário para usar o painel:
  - não fica com role operacional compatível com `/admin`
  - não tem restaurante associado
  - o app usa `isAdmin` + `restaurants.owner_id = auth.uid()` para liberar quase todo o admin
- Isso faz o login “dar certo”, mas o usuário ser redirecionado para `/` e o botão “Painel Admin” não conseguir avançar.

2. Ajustar o provisioning do usuário criado pelo Super Admin
- Atualizar `supabase/functions/admin-users/index.ts` para que a ação `create` prepare corretamente o novo acesso.
- Como você definiu o comportamento desejado:
  - criar a conta
  - permitir que a pessoa escolha a senha definitiva
  - depois levar para o onboarding do sistema/restaurante
- O fluxo de criação deve passar a:
  - criar o usuário com email
  - garantir que o perfil exista
  - atribuir role `admin` no `user_roles`
  - marcar o usuário como “precisa concluir onboarding / primeira senha” via metadado seguro no próprio auth user ou campo derivado já disponível no fluxo
- Não criar restaurante automaticamente, para respeitar seu requisito.

3. Implementar fluxo de primeiro acesso
- Ajustar o login/redirect no frontend para distinguir:
  - admin com restaurante já configurado → vai para `/admin`
  - admin sem restaurante → vai para onboarding/configuração inicial
  - usuário sem papel administrativo → continua fora do painel
- O ponto ideal é centralizar essa regra no `AuthContext` + rotas protegidas, para evitar decisões diferentes em cada página.

4. Corrigir a decisão de redirecionamento da home e do login
- Atualizar `src/pages/Auth.tsx` e `src/pages/Index.tsx`.
- Hoje:
  - `Auth.tsx` manda para `/admin` só se `isAdmin === true`
  - `Index.tsx` só aponta o botão para `/admin` quando `user && isAdmin`
- Depois da correção, a navegação deve considerar também “admin em onboarding”.
- Resultado esperado:
  - se o usuário já é admin, o botão “Painel Admin” nunca deve mandar de volta para `/auth`
  - se falta restaurante, deve abrir o fluxo de onboarding em vez da home pública

5. Corrigir a proteção do layout admin para o caso “admin sem restaurante”
- `src/components/AdminLayout.tsx` hoje protege apenas por `user` + `isAdmin`.
- Isso precisa continuar, mas com tratamento explícito para:
  - admin sem restaurante cadastrado
  - admin em primeira configuração
- Em vez de deixar a UI falhar silenciosamente ou parecer “sem acesso”, o layout deve carregar o onboarding/Configurações iniciais como estado válido do painel.

6. Ajustar os hooks dependentes de restaurante
- `src/hooks/useRestaurant.ts` hoje busca restaurante por `owner_id = user.id` e retorna `null` quando não existe.
- Isso é esperado para o primeiro acesso, mas hoje o restante da UI não trata esse caso como jornada oficial.
- O plano é padronizar:
  - `restaurant = null` + `isAdmin = true` = estado de onboarding
  - queries protegidas continuam habilitadas apenas com auth pronta
  - componentes como `AdminSidebar` e cabeçalho devem suportar ausência temporária de restaurante sem quebrar a navegação

7. Implementar definição de senha definitiva
- Adicionar um fluxo claro de “primeiro acesso / definir senha”.
- Como você quer que a senha criada pelo Super Admin seja temporária, o usuário precisa ser levado a redefinir a própria senha logo no início.
- Implementação proposta:
  - ao criar usuário pelo Super Admin, disparar fluxo de recuperação/definição de senha ou marcar necessidade de troca no primeiro login
  - no frontend, interceptar esse estado e enviar o usuário para a tela adequada antes do uso normal do painel
- Isso evita que a senha temporária vire senha permanente.

8. Garantir compatibilidade com o onboarding existente
- Reaproveitar `src/components/admin/Onboarding.tsx` e o fluxo já usado em `Restaurant.tsx`.
- Em vez de criar uma segunda experiência, usar o onboarding já existente como primeiro passo do admin sem restaurante.
- Assim, depois que o restaurante for salvo:
  - o `owner_id` fica associado ao usuário logado
  - o painel passa a funcionar naturalmente
  - o usuário deixa o estado de onboarding

9. Revisar o contrato do Super Admin ao criar usuários
- Ajustar `src/pages/superadmin/SuperUsers.tsx` para deixar claro no cadastro o que acontece:
  - conta criada
  - acesso administrativo liberado
  - primeira entrada exigirá definição de senha/continuação da configuração
- Também vale melhorar o feedback de sucesso para não parecer que o usuário já está “100% pronto” sem passar pelo onboarding.

10. Corrigir o sintoma visual de “pisca a autenticação”
- Esse pisca provavelmente vem da combinação:
  - usuário autenticado
  - `isAdmin`/roles carregando
  - rota `/admin` redirecionando para `/`
  - botão da home apontando novamente para `/auth`
- A correção é estabilizar a decisão de rota com base em:
  - auth inicializada
  - roles resolvidas
  - estado de onboarding/restaurante
- Isso elimina o loop visual e deixa o destino determinístico.

11. Verificação após implementação
- Criar novo usuário pelo Super Admin.
- Fazer login com esse usuário.
- Confirmar que:
  - não cai mais na home pública como destino final indevido
  - “Painel Admin” abre corretamente
  - se não houver restaurante, o usuário entra no onboarding
  - o onboarding salva o restaurante com `owner_id = auth.uid()`
  - depois disso o painel admin completo funciona
  - o fluxo de senha definitiva fica claro e utilizável

Detalhes técnicos
- Arquivos principais:
  - `supabase/functions/admin-users/index.ts`
  - `src/contexts/AuthContext.tsx`
  - `src/pages/Auth.tsx`
  - `src/pages/Index.tsx`
  - `src/components/AdminLayout.tsx`
  - `src/hooks/useRestaurant.ts`
  - `src/components/admin/Onboarding.tsx`
  - possivelmente `src/pages/admin/Dashboard.tsx` se o onboarding for exibido ali
- Regra central:
  - usuário criado pelo Super Admin para operar restaurante deve nascer com role `admin`
  - admin sem restaurante não é erro: é onboarding pendente
  - senha temporária não deve ser o estado final da conta
