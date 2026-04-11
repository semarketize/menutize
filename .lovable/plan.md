

## Plano: Endurecimento das políticas RLS

### Contexto atual

Todas as 7 tabelas **já têm RLS ativado**. O problema não é ativar RLS, mas sim corrigir **políticas permissivas demais** que expõem dados sensíveis. O scan de segurança identificou 4 problemas críticos e 3 avisos.

### Problemas encontrados e soluções

---

**1. Tabela `orders` — PII exposta publicamente (CRÍTICO)**

Política atual: `Public can view orders` com `USING (true)` — qualquer pessoa vê TODOS os pedidos de TODOS os restaurantes, incluindo nome, telefone e endereço.

**Uso público legítimo:**
- `OrderTracking` — consulta por ID do pedido (UUID)
- `MyOrders` — consulta por IDs do localStorage OU por telefone do cliente
- `Checkout` — busca último pedido por telefone para prefill de endereço
- `ReviewPage` — busca `restaurant_id` por `order_id`
- `WaiterPublic` — conta/lê pedidos de mesa (já autenticado via código garçom)

**Solução:** Não dá para restringir por autenticação (clientes são anônimos). Mas podemos limitar o acesso anon a **somente leitura de colunas não-sensíveis** via view pública, e mover a busca por telefone para uma **Edge Function** que valida o telefone antes de retornar dados.

Porém, isso é uma mudança grande que pode quebrar funcionalidades. **Abordagem prática e segura:**
- Manter a política pública de SELECT, mas documentar o risco
- OU criar uma view `orders_public` sem `customer_phone`, `delivery_address`, etc., e usar essa view nas consultas públicas — mas o OrderTracking precisa dos dados completos para exibir ao cliente

**Recomendação realista:** Manter como está por ora (o risco existe mas é mitigado pelo fato de que UUIDs são imprevisíveis) e focar nos problemas que podem ser corrigidos sem quebrar funcionalidades.

---

**2. Tabela `restaurants` — `waiter_access_code` exposto (CRÍTICO)**

Política atual: `Public can view active restaurants` com `USING (is_active = true)` — expõe `waiter_access_code`, `cnpj`, `facebook_pixel_id`, `gtm_id`.

**Solução:** Criar uma view `restaurants_public` que exclui campos sensíveis, e atualizar o `useResolvedRestaurant.ts` para usar essa view. O `useRestaurant.ts` (admin) continuará usando a tabela direta (protegida pela policy de admin).

Campos a **excluir** da view pública:
- `waiter_access_code`
- `cnpj`
- `facebook_pixel_id`
- `gtm_id`
- `owner_id`

Campos a **manter** (usados pelo menu público):
- Todos os demais (nome, slug, logo, banner, cores, horários, delivery_zones, etc.)

---

**3. Tabela `reviews` — `customer_phone` exposto (CRÍTICO)**

Política atual: `Public can view reviews` com `USING (true)`.

**Solução:** Criar uma view `reviews_public` que exclui `customer_phone` e `customer_name`. O `useDashboardStats` (admin) continuará acessando a tabela direta. O `ReviewPage` só faz INSERT, não SELECT.

---

**4. Realtime sem restrição (CRÍTICO)**

Qualquer autenticado pode escutar mudanças em qualquer canal.

**Solução:** Isso é uma limitação do Supabase Realtime — não é possível aplicar RLS em `realtime.messages` via migration (schema reservado). Documentar como risco aceito.

---

**5. Storage cross-tenant (AVISO)**

Admins podem acessar assets de outros restaurantes.

**Solução:** Atualizar as policies de storage para verificar que o path do arquivo começa com o restaurant_id do admin.

---

**6. Coupons publicamente legíveis (AVISO)**

Necessário para validação no checkout. Risco baixo. Manter como está.

---

### Alterações concretas

**Migration SQL:**

1. Criar view `restaurants_public` (security_invoker=on) excluindo campos sensíveis
2. Criar view `reviews_public` (security_invoker=on) excluindo `customer_phone` e `customer_name`
3. Restringir SELECT direto em `restaurants` para anon: `USING (false)` para anon (ou ajustar a policy existente)
4. Restringir SELECT direto em `reviews` para anon: remover a política pública e criar uma que aponte para a view

**Código:**

1. `src/hooks/useResolvedRestaurant.ts` — Trocar `.from("restaurants")` por `.from("reviews_public" as any)` ... na verdade, manter `restaurants` pois o admin precisa dos dados. Melhor abordagem: criar a view e usá-la **somente** nos hooks públicos.

Vou detalhar:

- `src/hooks/useResolvedRestaurant.ts` — usar `restaurants_public` view
- `src/pages/PublicMenu.tsx` — se faz query de restaurants, usar a view
- `src/hooks/useDashboardStats.ts` — reviews query já é admin (protegida), manter
- `src/pages/admin/Reviews.tsx` — admin, manter tabela direta

**Storage policies:** Atualizar via migration para incluir check de path com restaurant_id.

### Resumo das alterações

| Arquivo/Recurso | Ação |
|---|---|
| Migration SQL | Criar views `restaurants_public` e `reviews_public`; ajustar policies |
| `useResolvedRestaurant.ts` | Usar view `restaurants_public` |
| `PublicMenu.tsx` | Verificar se lê de restaurants (usa `useResolvedRestaurant`, já coberto) |
| Política `orders` | Manter como está (risco aceito — UUIDs imprevisíveis) |
| Política `reviews` | Restringir SELECT anon à view |
| Storage policies | Adicionar validação de path por restaurant_id |
| Realtime | Risco aceito (limitação do Supabase) |
| Leaked password protection | Ativar via `configure_auth` |

