

## Plano: Botão "Super Admin" condicional no AdminSidebar

Adicionar um link para `/superadmin` no footer do `AdminSidebar`, visível apenas quando `isSuperAdmin` for `true`.

### Alteração em `src/components/AdminSidebar.tsx`
- Importar `Shield` (lucide-react)
- Extrair `isSuperAdmin` do `useAuth()`
- No `SidebarFooter`, antes do "Meu Perfil", renderizar condicionalmente um item com ícone `Shield` e texto "Super Admin" linkando para `/superadmin`

Apenas 1 arquivo editado, sem migrações.

