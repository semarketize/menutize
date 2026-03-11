

## Plano: Página "Meu Perfil"

Criar uma página de perfil acessível tanto pelo admin quanto pelo super admin, onde o usuário pode ver e editar seus dados pessoais (nome, avatar) e alterar sua senha.

### 1. Nova página `src/pages/admin/Profile.tsx`
- Card com avatar (upload via ImageUpload existente), nome completo editável, email (read-only, vindo do AuthContext)
- Seção para alterar senha (senha atual não necessária via Supabase `updateUser`)
- Usa `supabase.from("profiles")` para carregar/salvar nome e avatar
- Usa `supabase.auth.updateUser({ password })` para trocar senha
- Layout consistente com as outras páginas admin (Card, Form, Button)

### 2. Rota e sidebar
**`src/App.tsx`**: Adicionar rota `/admin/profile` dentro do AdminLayout e `/superadmin/profile` dentro do SuperAdminLayout

**`src/components/AdminSidebar.tsx`**: Adicionar item "Meu Perfil" com ícone `UserCircle` no footer, acima do botão "Sair"

**`src/components/SuperAdminSidebar.tsx`**: Mesmo item no footer

### 3. Arquivos impactados
- **Novo**: `src/pages/admin/Profile.tsx`
- **Editar**: `src/App.tsx` (2 rotas)
- **Editar**: `src/components/AdminSidebar.tsx` (link perfil no footer)
- **Editar**: `src/components/SuperAdminSidebar.tsx` (link perfil no footer)

Sem migrações necessárias -- a tabela `profiles` já existe com `full_name` e `avatar_url`.

