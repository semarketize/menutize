

## Restringir `/admin/payments/e2e-test` a superadministradores

A página de teste E2E está hoje exposta como rota `admin` (qualquer dono de restaurante autenticado pode abrir), mas ela existe apenas para validação interna da plataforma. Vou movê-la para o painel super admin.

### Mudanças

**1. Remover do painel admin**
- Em `src/App.tsx`: remover a rota `/admin/payments/e2e-test` (e o lazy import correspondente).
- Em `src/components/AdminSidebar.tsx`: remover qualquer link de menu que aponte pra ela (se existir).

**2. Adicionar ao painel super admin**
- Em `src/App.tsx`: registrar nova rota `/superadmin/payments-e2e-test` dentro do bloco protegido por `SuperAdminLayout` (que já valida `isSuperAdmin` e redireciona quem não for).
- Em `src/components/SuperAdminSidebar.tsx`: adicionar item de menu "Teste E2E Pagar.me" (ícone `FlaskConical`) na seção de governança/operação.

**3. Ajustar a página em si**
- `src/pages/admin/PaymentsE2ETest.tsx` → mover para `src/pages/superadmin/SuperPaymentsE2ETest.tsx` (mesma localização lógica das demais páginas super).
- A página hoje depende de `useRestaurant()` (restaurante do usuário logado). Como super admin não tem restaurante próprio, trocar por um seletor: dropdown listando todos os restaurantes (via `supabase.from("restaurants").select("id, name").order("name")`) para escolher contra qual rodar o teste sandbox. O `restaurant_id` selecionado é enviado no body da edge function (que já aceita body OU query desde o último ajuste).

**4. Proteção defensiva**
- Mesmo dentro do `SuperAdminLayout`, adicionar guarda no topo da página (`if (!isSuperAdmin) return <Navigate to="/auth" replace />`) como segunda camada — padrão já usado em outras páginas super.

### Fora de escopo

- Não mexer na lógica da edge function `pagarme-e2e-test` (já está correta após a última iteração: aceita body+query e bloqueia chaves `sk_live_`).
- Não mexer no fluxo de pagamento real do checkout do cliente.

### Resultado

- Donos de restaurante deixam de ver e acessar a rota — `/admin/payments/e2e-test` passa a cair no `NotFound`.
- Superadmin acessa via sidebar do `/superadmin`, escolhe o restaurante de teste e roda a validação sandbox normalmente.

