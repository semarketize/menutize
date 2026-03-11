

## Plano: Painel Super Administrativo

### Visao Geral

Criar um role `super_admin` no sistema com um painel dedicado em `/superadmin` que permite gerenciar todos os restaurantes, usuarios, pedidos e configuracoes do sistema de forma centralizada. O email `semarketize@gmail.com` sera configurado como super admin.

### 1. Migracao de Banco de Dados

- Adicionar valor `super_admin` ao enum `app_role`
- Criar funcao `has_role` atualizada que aceite o novo valor (ja aceita, pois usa o enum)
- Inserir role `super_admin` para o usuario com email `semarketize@gmail.com` via query na tabela `user_roles`
- Criar RLS policies para que `super_admin` tenha acesso total a todas as tabelas (restaurants, orders, products, categories, profiles, user_roles)

### 2. Autenticacao e Roteamento

**`src/contexts/AuthContext.tsx`**:
- Adicionar estado `isSuperAdmin` que verifica `has_role(uid, 'super_admin')`
- Expor no contexto

**`src/App.tsx`**:
- Adicionar rota `/superadmin` com layout proprio (`SuperAdminLayout`)
- Sub-rotas: dashboard, restaurantes, usuarios, pedidos globais

**`src/components/SuperAdminLayout.tsx`**:
- Layout com sidebar dedicada (cor diferente do admin - tom escuro/azul para diferenciar)
- Protecao: redireciona se nao for `super_admin`

### 3. Paginas do Super Admin

**`src/pages/superadmin/SuperDashboard.tsx`** - Dashboard Global:
- Total de restaurantes cadastrados
- Total de usuarios
- Total de pedidos (hoje / mes)
- Faturamento total da plataforma
- Grafico de pedidos por dia (ultimos 30 dias)
- Grafico de novos restaurantes por mes

**`src/pages/superadmin/SuperRestaurants.tsx`** - Gestao de Restaurantes:
- Tabela com todos os restaurantes (nome, dono, telefone, status, data criacao)
- Filtros por status (ativo/inativo)
- Acoes: ativar/desativar restaurante, ver detalhes
- Dialog de detalhes: dados completos, total de pedidos, total de produtos

**`src/pages/superadmin/SuperUsers.tsx`** - Gestao de Usuarios:
- Tabela com todos os perfis + roles (join profiles + user_roles)
- Colunas: nome, email (via edge function), role, data criacao
- Acoes: adicionar/remover role admin, desativar usuario
- Busca por nome/email

**`src/pages/superadmin/SuperOrders.tsx`** - Pedidos Globais:
- Tabela com todos os pedidos de todos os restaurantes
- Filtros: restaurante, status, tipo, data
- Visualizacao do pedido em dialog

### 4. Edge Function para Dados de Auth

**`supabase/functions/admin-users/index.ts`**:
- Endpoint protegido (verifica super_admin via service role)
- Lista usuarios do `auth.users` com email, created_at, last_sign_in
- Necessario porque `auth.users` nao e acessivel pelo client SDK

### 5. Arquivos a Criar/Editar

Novos:
- `src/components/SuperAdminLayout.tsx`
- `src/components/SuperAdminSidebar.tsx`
- `src/pages/superadmin/SuperDashboard.tsx`
- `src/pages/superadmin/SuperRestaurants.tsx`
- `src/pages/superadmin/SuperUsers.tsx`
- `src/pages/superadmin/SuperOrders.tsx`
- `src/hooks/useSuperAdmin.ts` (queries globais)
- `supabase/functions/admin-users/index.ts`

Editados:
- `src/contexts/AuthContext.tsx` - adicionar `isSuperAdmin`
- `src/App.tsx` - rotas `/superadmin/*`
- `src/pages/Auth.tsx` - redirecionar super_admin para `/superadmin`

Migracoes SQL:
- ALTER TYPE app_role ADD VALUE 'super_admin'
- RLS policies para super_admin em todas as tabelas
- INSERT role para semarketize@gmail.com

### 6. Seguranca

- Super admin tem acesso total via `has_role(auth.uid(), 'super_admin')` em todas as RLS policies
- Edge function valida token + verifica role super_admin antes de retornar dados de auth.users
- Nenhum dado sensivel exposto no client sem verificacao server-side

