
Objetivo: corrigir a inconsistência de navegação entre painel administrativo e superadministrativo para usuários com os dois acessos, e melhorar a UX para que a troca entre contextos fique clara, previsível e sempre disponível.

1. Corrigir a causa real do bloqueio de rota
- Hoje o sistema trata `super_admin` como destino único.
- Em `AuthContext`, quando o usuário tem papel de superadministrador, o fluxo encerra cedo e define `accessState = "super_admin"`, sem preservar adequadamente a experiência de quem também é dono/admin de restaurante.
- Em `AdminLayout`, existe um bloqueio explícito que redireciona qualquer `accessState === "super_admin"` para `/superadmin`, o que impede entrar em `/admin` mesmo digitando a URL manualmente.
- Resultado: depois que o usuário ganha `super_admin`, ele fica “preso” no painel superadministrativo.

2. Ajustar o modelo de acesso para suportar acesso duplo
- Manter os papéis separados:
  - `isSuperAdmin`
  - `isAdmin`
- Parar de usar o `accessState` como se ele representasse um único painel possível.
- Atualizar a resolução de acesso para permitir cenário de dupla permissão:
  - usuário só admin → fluxo admin normal
  - usuário só super admin → fluxo superadmin
  - usuário com ambos → entra no admin por padrão, mas pode alternar para o superadmin
- A regra aprovada por você será:
  - destino padrão ao entrar: painel admin
  - alternância visível: botão nos dois painéis

3. Ajustar a regra de destino inicial
- Revisar `src/lib/access-state.ts` para que o destino padrão deixe de forçar `/superadmin` quando o usuário também puder usar `/admin`.
- Implementação recomendada:
  - ou criar um estado explícito de acesso duplo, como `admin_and_super_admin`
  - ou parar de decidir o destino apenas pelo `accessState` e passar a usar também `isAdmin` + `isSuperAdmin`
- Preferência técnica:
  - manter `accessState` para onboarding/password/access denied
  - usar flags de papel para decidir o painel inicial quando houver dupla permissão

4. Corrigir o `AuthContext` para não mascarar o papel admin
- Em `src/contexts/AuthContext.tsx`, hoje o bloco:
  - detecta `nextIsAdmin`
  - detecta `nextIsSuperAdmin`
  - mas ao entrar em `nextIsSuperAdmin`, faz `return` antes de avaliar o restaurante
- Refatorar para:
  - continuar descobrindo se o usuário também é admin
  - continuar descobrindo se ele possui restaurante / onboarding pendente quando necessário
  - preservar ambos os papéis em vez de colapsar tudo em “super_admin”
- Isso é a base da correção; sem isso, qualquer ajuste visual ficará inconsistente.

5. Liberar o acesso ao painel admin para superadministradores com papel admin
- Em `src/components/AdminLayout.tsx`, remover a lógica que hoje expulsa todo `accessState === "super_admin"` de volta para `/superadmin`.
- Nova regra:
  - se o usuário não tiver permissão admin, sai do `/admin`
  - se tiver permissão admin, pode permanecer em `/admin`, mesmo sendo também superadmin
- Também preservar os fluxos especiais:
  - setup de senha
  - onboarding
  - usuário autenticado sem acesso

6. Corrigir o roteamento inicial da raiz e do login
- Revisar:
  - `src/pages/Index.tsx`
  - `src/pages/Auth.tsx`
- Hoje ambos dependem de `getAccessDestination(accessState)`, que tende a mandar o usuário para `/superadmin`.
- Ajustar para que:
  - usuário com admin + superadmin vá para `/admin`
  - usuário apenas superadmin vá para `/superadmin`
  - usuário apenas admin vá para `/admin`
- Isso evita cair de volta no painel superadministrativo após refresh, login ou navegação direta.

7. Criar alternância clara entre os dois painéis
- Melhorar a UX com um atalho visível nos dois lados:
  - no `AdminSidebar`, manter e melhorar o link “Super Admin”
  - no `SuperAdminSidebar`, adicionar botão/link destacado “Ir para Painel Admin”
- Esse atalho deve ser tratado como “troca de contexto”, não apenas mais um item perdido no menu.
- Recomendo:
  - no admin: botão com ícone de escudo, texto “Super Admin”
  - no superadmin: botão com ícone de loja/dashboard, texto “Painel do Restaurante”
- Se o usuário não tiver restaurante/admin válido, esse botão não aparece.

8. Melhorar significativamente a UX do painel superadministrativo
- O layout atual do superadmin está funcional, mas fraco em hierarquia visual e orientação.
- Melhorias propostas:
  - header mais claro com título, subtítulo e contexto do ambiente
  - CTA de troca para “Painel Admin” no topo, não só no menu lateral
  - estrutura visual mais próxima do admin para reduzir estranhamento
  - melhor diferenciação visual entre “gestão global” e “gestão do restaurante”
- Direção de design:
  - manter consistência com o sistema atual
  - dar identidade própria ao superadmin sem parecer outro produto
  - priorizar clareza de navegação e retorno

9. Ajustar o menu lateral do superadmin para reduzir confusão
- Em `src/components/SuperAdminSidebar.tsx`:
  - incluir o botão de volta ao admin
  - reorganizar itens com melhor agrupamento
  - destacar menos a navegação técnica e mais o fluxo principal
- Também revisar o item “Meu Perfil”:
  - hoje ele aponta para `/superadmin/profile`, mas a rota usa o mesmo componente de perfil do admin
  - vale padronizar a experiência para não parecer rota separada sem necessidade

10. Revisar a coerência do menu lateral do admin
- Em `src/components/AdminSidebar.tsx`:
  - manter o link para superadmin apenas para quem tem acesso
  - destacar esse link como troca de painel, não como item comum de navegação operacional
- Isso melhora a percepção de “estou mudando de área” em vez de “abrindo mais uma tela”.

11. Validar todos os cenários de navegação
- Testar logicamente os casos:
  - usuário apenas admin
  - usuário apenas superadmin
  - usuário com admin + superadmin
  - usuário admin sem restaurante concluído
  - usuário sem acesso
- Fluxos críticos a garantir:
  - login
  - refresh em `/`
  - acesso direto a `/admin`
  - acesso direto a `/superadmin`
  - troca de painel via botão nos dois lados
  - logout

12. Correção adicional recomendada de qualidade
- Há um warning em `SuperDashboard` relacionado a refs em componentes de gráfico.
- Isso não é a causa do problema de rota, mas vale corrigir junto porque impacta estabilidade e qualidade do painel superadmin.
- Revisar a composição de `recharts` e qualquer wrapper/custom tooltip/grid que esteja sendo usado de forma incompatível.

Arquivos principais a revisar
- `src/contexts/AuthContext.tsx`
- `src/lib/access-state.ts`
- `src/pages/Index.tsx`
- `src/pages/Auth.tsx`
- `src/components/AdminLayout.tsx`
- `src/components/AdminSidebar.tsx`
- `src/components/SuperAdminLayout.tsx`
- `src/components/SuperAdminSidebar.tsx`
- opcionalmente para polimento visual:
  - `src/pages/superadmin/SuperDashboard.tsx`

Resultado esperado
- O usuário com acesso duplo entra no painel admin por padrão.
- Esse mesmo usuário consegue abrir o superadmin quando quiser.
- O usuário também consegue voltar do superadmin para o admin sem ficar preso.
- A navegação deixa de depender de redirecionamentos conflitantes.
- O superadmin passa a ter uma UX mais clara, mais elegante e com troca de contexto explícita.
