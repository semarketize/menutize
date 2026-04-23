
Objetivo: reconstruir o fluxo de acesso admin para eliminar o “clique que não faz nada”, o pisca-pisca entre `/`, `/auth` e `/admin`, e garantir que usuários criados pelo Super Admin caiam sempre no destino correto: definir senha, fazer onboarding e então usar o painel.

1. Corrigir a causa real do bug na entrada do painel
- O problema principal não está só no botão da home.
- Hoje o fluxo depende de estados transitórios (`user`, `loading`, `isAdmin`, `hasRestaurant`) que mudam em momentos diferentes.
- Resultado atual:
  - na home, o botão pode apontar para `/auth` enquanto o acesso ainda está sendo resolvido
  - em `/auth`, a tela retorna `null` enquanto `loading` é `true`
  - quando o usuário já está logado, a rota pode oscilar entre `/auth`, `/` e `/admin`
- Isso explica o sintoma descrito: “a logo some”, parece que vai redirecionar, mas no fim nada conclui.

2. Reestruturar o AuthContext para expor um estado de acesso realmente resolvido
- Refatorar `src/contexts/AuthContext.tsx` para separar claramente:
  - sessão restaurada
  - papéis carregados
  - restaurante carregado
  - destino final do usuário
- Em vez de espalhar decisões por várias páginas, o contexto deve produzir um estado único, por exemplo:
  - `anonymous`
  - `super_admin`
  - `admin_requires_password_setup`
  - `admin_onboarding`
  - `admin_ready`
  - `authenticated_without_access`
- Também ajustar o ciclo de carregamento para não permitir renderização/redirect antes da conclusão desse estado.
- A lógica deve seguir o padrão seguro:
  - assinar `onAuthStateChange`
  - restaurar sessão
  - só depois liberar rotas e queries autenticadas

3. Parar de usar `/auth` como rota intermediária para usuário já autenticado
- Revisar `src/pages/Index.tsx`.
- O botão “Painel Admin” não deve depender de um `target` calculado com `loading` de forma que mande para `/auth` por padrão.
- Novo comportamento:
  - se a autenticação ainda estiver resolvendo, mostrar estado de carregamento/desabilitar o botão
  - se não estiver logado, ir para `/auth`
  - se estiver logado, ir direto para a rota final correta com base no estado resolvido
- Isso elimina a sensação de clique “sem efeito”.

4. Transformar `/auth` em página estável, sem tela em branco
- Revisar `src/pages/Auth.tsx`.
- Remover o padrão atual de `if (loading) return null`, porque isso gera tela vazia durante o momento mais sensível do fluxo.
- Em vez disso:
  - mostrar loader visual consistente
  - só redirecionar quando o estado de acesso estiver resolvido
- Também simplificar a ordem de redirect:
  - super admin -> `/superadmin`
  - admin com troca de senha -> `/reset-password?setup=1`
  - admin sem restaurante -> `/admin`
  - admin pronto -> `/admin`
  - autenticado sem acesso administrativo -> `/`
- Centralizar essa decisão numa função utilitária compartilhada com a home para evitar divergência.

5. Blindar `AdminLayout` para onboarding ser um estado oficial, não um fallback frágil
- Revisar `src/components/AdminLayout.tsx`.
- Manter o onboarding dentro do painel, mas somente depois do estado de acesso estar resolvido.
- Regras:
  - sem usuário -> `/auth`
  - admin com senha temporária -> `/reset-password?setup=1`
  - admin sem restaurante -> renderizar `Onboarding`
  - admin pronto -> renderizar layout normal
  - usuário autenticado sem role admin -> voltar para `/`
- Isso evita cair na home e voltar para `/auth` em loop.

6. Ajustar a resolução de restaurante para não derrubar o fluxo no primeiro acesso
- Revisar `src/hooks/useRestaurant.ts`.
- Hoje `restaurant = null` é esperado no primeiro acesso, mas precisa ser tratado como estado válido.
- Ajustes:
  - manter query habilitada apenas após auth pronta
  - distinguir “não existe restaurante ainda” de “erro ao consultar”
  - após salvar o onboarding, sincronizar imediatamente o contexto de acesso
- Isso evita atrasos onde o restaurante já foi criado, mas a UI ainda se comporta como se não existisse.

7. Revalidar o provisioning do usuário criado pelo Super Admin
- Revisar `supabase/functions/admin-users/index.ts`.
- Garantir que o usuário criado saia com:
  - perfil existente em `profiles`
  - role `admin` em `user_roles`
  - metadata de `requires_password_setup: true`
- Também verificar se a função continua consistente com os fluxos já implementados e não está criando conta “válida no auth” mas “incompleta” para o painel.
- Se necessário, padronizar melhor a resposta da função para o frontend refletir esse estado de “primeiro acesso”.

8. Revisar o fluxo de definição de senha inicial
- Revisar `src/pages/ResetPassword.tsx`.
- O primeiro acesso precisa funcionar como etapa obrigatória antes do onboarding.
- Ajustes:
  - garantir que o usuário autenticado com senha temporária consiga abrir a rota de setup sem depender de estados instáveis
  - ao concluir a troca de senha, atualizar a sessão e o metadata
  - depois redirecionar diretamente para `/admin`, onde o onboarding aparecerá se ainda não houver restaurante
- Isso precisa ser deterministicamente encadeado: login -> definir senha -> onboarding -> painel.

9. Padronizar o destino de navegação em um único helper
- Criar uma pequena camada utilitária de roteamento de acesso usada por:
  - `Index.tsx`
  - `Auth.tsx`
  - `AdminLayout.tsx`
  - possivelmente `SuperAdminLayout.tsx`
- Exemplo de responsabilidade desse helper:
  - receber o estado resolvido do auth
  - devolver a rota correta e se deve renderizar loader, redirect ou tela atual
- Isso reduz regressões, porque hoje cada arquivo toma decisões próprias.

10. Melhorar a experiência visual do botão “Painel Admin”
- Ajustar a home para o botão não parecer quebrado:
  - estado “Verificando acesso...” enquanto o auth resolve
  - desabilitado temporariamente se necessário
  - nunca mandar silenciosamente para uma tela vazia
- Se o usuário já estiver logado, o clique deve ter resposta previsível imediata.

11. Verificação completa após reconstrução
- Testar estes cenários:
  - visitante deslogado clicando em “Painel Admin” -> vai para `/auth`
  - admin recém-criado fazendo login -> vai para `/reset-password?setup=1`
  - após definir senha -> vai para `/admin` e vê onboarding
  - após concluir onboarding -> entra no painel completo
  - admin já configurado clicando em “Painel Admin” na home -> entra direto no painel
  - super admin clicando em “Painel Admin” -> entra em `/superadmin`
  - usuário autenticado sem permissão admin -> permanece fora do painel sem loop
- Também revalidar refresh de página em `/admin`, `/auth` e `/reset-password`.

12. Arquivos principais para ajustar
- `src/contexts/AuthContext.tsx`
- `src/pages/Index.tsx`
- `src/pages/Auth.tsx`
- `src/components/AdminLayout.tsx`
- `src/hooks/useRestaurant.ts`
- `src/pages/ResetPassword.tsx`
- `supabase/functions/admin-users/index.ts`
- possivelmente um novo utilitário compartilhado de decisão de rota

Resultado esperado
- O clique em “Painel Admin” volta a funcionar sempre.
- Não haverá mais tela em branco nem pisca-pisca entre rotas.
- Usuários criados pelo Super Admin seguirão um fluxo consistente:
  - login
  - definir senha definitiva
  - onboarding do restaurante
  - painel admin
- A lógica de acesso ficará centralizada e previsível, em vez de distribuída e sujeita a estados intermediários.
