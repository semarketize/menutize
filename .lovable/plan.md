

## Diagnóstico — varredura completa de bugs e inconsistências

Mapeei o sistema todo. Achados que **realmente afetam** o uso (não cosmético):

### 🔴 Críticos (quebram silenciosamente / instabilidade)

**1. KDS — canal Realtime re-subscreve a cada toque no botão de som**
`src/pages/admin/KDS.tsx` linha 107: deps incluem `soundEnabled`. Toda vez que o usuário clica "🔊 / 🔇", o canal fecha e reabre → quota Realtime gasta + risco de perder evento de pedido novo no instante da troca. Mesmo bug do `OrderNotificationContext` que já corrigi.

**2. ConversationsTab — re-subscribe a cada conversa selecionada**
`src/components/admin/ConversationsTab.tsx` linha 149: deps incluem `selectedPhone`. Cada vez que admin clica numa conversa, o canal de mensagens cai e sobe de novo. Mesma classe de bug.

**3. `MyOrders` — query direta na tabela `orders` (inconsistente com correção feita no Checkout)**
`src/pages/MyOrders.tsx` linha 71-80: busca por `id IN (...)` direto na tabela. Funciona pela RLS pública, mas:
- Sem tratamento de `error` (silent fail).
- Inconsistente com o padrão estabelecido (Checkout já usa edge function).
- Se o pedido foi excluído pelo admin, a query retorna vazio sem aviso → usuário vê "Nenhum pedido recente" mesmo tendo pedidos no localStorage. Melhor logar e remover IDs inválidos do localStorage.

**4. `ResetPassword` — `setTimeout(3000)` duplicado**
Linha 66: depois do sucesso, espera 3 segundos pra navegar pro login. Plano anterior só removeu o timeout do "checking", esse persistiu. UX ruim — usuário fica olhando "Você será redirecionado..." por 3s sem feedback.

**5. `RestaurantInfoSheet` lê `manually_closed`/`manually_opened` mas a UI de toggle foi removida**
Linha 25-29: ainda passa esses campos pro `isRestaurantOpen`. Se houver dado legado `manually_opened=true` em algum restaurante (de antes da remoção do switch), o cardápio público mostra "Aberto" mesmo fora do horário, **e o admin não tem mais como desligar**. Mesmo problema no `PublicMenu` linha 138-142 e `AdminSidebar` linha 92-98.

**Decisão**: o jeito correto é **ignorar esses dois campos no front** (passar `false` sempre) e deixar o controle 100% pelos `working_hours`. Se admin quer fechar fora do horário, edita os horários. Os campos no DB ficam stale mas inertes.

### 🟡 Importantes

**6. `useRestaurant` ainda usa `.single()` em insert/update**
Linhas 40, 49, 57: 3 chamadas. Em insert recém-criado é seguro (a row existe), mas se a sessão expirou no meio da mutation, `.single()` joga PGRST116 antes de a RLS dar uma mensagem útil. Trocar pra `.maybeSingle()` + checar `null`.

**7. AdminSidebar — imports não usados**
`Power`, `Loader2` (linhas 15-16) — restos do switch removido. Tree-shake cuida, mas polui o arquivo.

**8. `ProductDialog` warning eslint** (já existente): `key={idx}` em dayLabels.map — labels são estáveis ("Dom", "Seg", etc.), pode usar `key={label}`.

**9. `Checkout` — abandoned cart spamando**
Linha 239-253: insere registro toda vez que phone digit count >= 10 e `abandonedCartSaved.current` resetar (que é por mount). Se usuário voltar/avançar 5 vezes, gera 5 entradas. Plano anterior listou mas não resolveu. Fix simples: deduplicate por `(restaurant_id, customer_phone)` no client antes de inserir.

**10. `Auth.tsx` — flash de "Carregando..."**
Linha 71-77: enquanto `loading=true`, mostra "Carregando..." centralizado. Em logout, é instantâneo então OK; em primeiro acesso pode aparecer 200ms. Trocar pra `null` (deixa o background do form aparecer).

### 🟢 Polimento

**11. `useDashboardStats` — analytics query refetch com period change** — deps `topPeriod` no `queryKey` é correto, OK.

**12. `WaiterPublic` `setTimeout(...)` em refetch (linha 221)** — gambiarra pra esperar invalidate. Pequeno mas funciona.

## Plano de correção

### 1. Estabilizar canais Realtime (KDS + ConversationsTab)
Aplicar o mesmo padrão do `OrderNotificationContext`: usar refs pra valores mutáveis (`soundEnabled`, `selectedPhone`), deps mínimas (`restaurant?.id`, `restaurantId`).

### 2. Padronizar `MyOrders` na edge function
- Trocar query direta por `supabase.functions.invoke("search-orders-by-phone", { mode: "by_ids" })` — adicionar esse modo na function (ou estender o existente pra aceitar `ids` opcional).
- Tratar erro: se algum ID retornar vazio, remover do localStorage.

### 3. Remover `setTimeout(3000)` do `ResetPassword`
Trocar por `navigate` imediato após `await updateUser`. O toast de sucesso já dá feedback.

### 4. Ignorar `manually_closed`/`manually_opened` no front
Em 3 arquivos:
- `PublicMenu.tsx` linha 138-142 → passar `false, false`.
- `RestaurantInfoSheet.tsx` linha 25-29 → idem.
- `AdminSidebar.tsx` linha 92-98 → idem.
Status passa a refletir **só** os `working_hours`. Quem quer fechar fora do horário edita horário em Configurações.

### 5. Trocar `.single()` por `.maybeSingle()` no `useRestaurant`
3 trocas, com null-check: se update retornar null, jogar erro amigável "Sessão expirou. Faça login novamente."

### 6. Limpar `AdminSidebar`
Remover imports `Power` e `Loader2`.

### 7. Dedup de `abandoned_carts`
Antes do `insert`, fazer um `select id` por `(restaurant_id, customer_phone, recovered=false)` — se já existe registro nas últimas 24h, fazer `update` (refresh `updated_at`+items) em vez de `insert`. Sem migration nova.

### 8. `Auth.tsx` — fallback null
Trocar div "Carregando..." por `return null` quando `loading=true`. AuthContext já trata redirect.

### 9. `ProductDialog` — key estável
`key={label}` em vez de `key={idx}`.

## Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `src/pages/admin/KDS.tsx` | Ref pra `soundEnabled`, deps mínimas |
| `src/components/admin/ConversationsTab.tsx` | Ref pra `selectedPhone`, deps mínimas |
| `src/pages/MyOrders.tsx` | Edge function + tratamento de erro + cleanup de localStorage |
| `supabase/functions/search-orders-by-phone/index.ts` | Adicionar modo `by_ids` |
| `src/pages/ResetPassword.tsx` | Remover setTimeout(3000) |
| `src/pages/PublicMenu.tsx` | Ignorar manually_* |
| `src/components/menu/RestaurantInfoSheet.tsx` | Ignorar manually_* |
| `src/components/AdminSidebar.tsx` | Ignorar manually_* + remover imports |
| `src/hooks/useRestaurant.ts` | `.maybeSingle()` + null-check |
| `src/pages/Checkout.tsx` | Dedup do abandoned_cart insert |
| `src/pages/Auth.tsx` | Fallback null |
| `src/components/admin/ProductDialog.tsx` | key={label} |

## O que NÃO muda
- Schema do banco. RLS. Auth. Pagamentos. Layout do cardápio. Fluxo de pedido. Drivers, CMV, KDS visual, super admin.

## Fora deste loop (reservar pra depois)
- Migration removendo `manually_closed`/`manually_opened` do DB (após validar 2 semanas).
- RLS mais estrita em `orders` (hoje `Public can view orders` USING `true`).
- Refator dos `as any` (579 ocorrências).
- Reduzir o sino do Reports.tsx (1811 linhas) em sub-componentes.

## Métricas esperadas
- KDS aberto 1h: **1 canal Realtime estável** (era 1 canal por toque no botão de som).
- ConversationsTab: **1 canal estável** (era 1 por seleção de conversa).
- ResetPassword: **redirect imediato** (era 3s de espera).
- Cardápio público: **status sempre confiável** (só horário, sem campo morto).
- abandoned_carts: **1 row por cliente/restaurante** em vez de spam.

## Testes pós-implementação
1. Admin → KDS → clicar 5 vezes no botão de som → DevTools/WS: 1 canal único mantido.
2. Admin → CRM/Conversas → trocar entre 5 conversas → 1 canal único.
3. Reset password → completar → redireciona direto pra login.
4. Cardápio público de um restaurante: status "Aberto/Fechado" só baseado em horário.
5. Cliente fazer 3 abandonos seguidos → 1 row no `abandoned_carts` (não 3).
6. `/auth` em primeiro acesso: sem flash de "Carregando...".

