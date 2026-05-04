# Atualização do endpoint `app-context` para Marketize

## Contexto importante

O endpoint `app-context` já existe e está funcional, junto com:
- Tabela `external_api_keys` (id, restaurant_id, owner_id, key_hash, key_prefix, last_used_at, revoked_at) — vou **reusá-la** em vez de criar `integration_api_keys` paralela. "Ativa" = `revoked_at IS NULL`.
- UI de gerar/revogar key em **Configurações do Restaurante → Integrações** (`IntegrationsMarketizeCard`), já mostra a key em texto plano uma única vez.
- Edge function pública (`verify_jwt = false`) com CORS, validação SHA-256 e atualização de `last_used_at`.

Não existe tabela `customers` no schema — clientes são derivados de `orders` agrupando por `customer_phone`. O payload anonimiza o telefone para um `external_id` estável (`cust_<sha256(restaurant_id+phone)[:16]>`), sem expor o telefone bruto.

## Mudanças

### 1. Edge function `supabase/functions/app-context/index.ts` (reescrita do payload)

Manter autenticação/CORS/cache atuais e trocar o `buildSummary` para devolver **exatamente** o contrato pedido:

```json
{
  "summary": { "active_menus", "orders_last_7d", "orders_last_30d",
               "revenue_last_7d", "revenue_last_30d", "average_ticket",
               "top_items": [{ "name", "qty" }] },
  "customers": [ { "external_id", "display_name", "status",
                   "lifetime_value", "first_seen_at", "last_seen_at", "tags" } ],
  "recent_activity": [ { "external_id", "customer_external_id", "type",
                         "occurred_at", "value", "metadata": { "items", "channel" } } ]
}
```

Regras de cálculo:
- `active_menus`: count de `categories` ativas do restaurante (proxy de "menus ativos").
- `orders_last_7d/30d`: count de orders nos períodos.
- `revenue_last_7d/30d`: soma de `total_amount` de orders pagas/concluídas (`payment_status='paid'` ou status em `delivered/completed/ready/out_for_delivery`).
- `average_ticket`: revenue_30d / orders_pagas_30d.
- `top_items`: top 5 por quantidade somando o array `items` (jsonb) dos pedidos dos últimos 30 dias.
- `customers`: agrupa orders por `customer_phone` (filtra null), considera apenas quem tem alguma order nos últimos 180 dias, ordena por `last_seen_at` DESC, limita a 500.
  - `external_id`: `cust_` + sha256(`restaurant_id + ':' + phone`)[:16] — estável, irreversível.
  - `display_name`: a partir de `customer_name` mais recente → primeiro nome + inicial do sobrenome (ex: "João S."). Se não houver nome, `Cliente #<últimos 4 do external_id>`.
  - `lifetime_value`: soma de `total_amount` de orders concluídas do telefone.
  - `first_seen_at` / `last_seen_at`: min/max `created_at`.
  - `status`: `vip` se LTV está no top 10% do restaurante; senão `active` (compra ≤30d), `inactive` (30–90d), `churned` (>90d).
  - `tags`: heurísticas leves — `["delivery"]`, `["pickup"]`, `["dine_in"]` conforme `order_type` predominante; `["loyalty"]` se restaurant.loyalty_enabled e telefone tem progresso.
- `recent_activity`: últimos 30 dias, máx 1000, ordenado por `occurred_at` DESC. Une dois feeds:
  - orders → `type: "order"`, `external_id: "ord_<order.id>"`, `value: total_amount`, `metadata.items = items.length`, `metadata.channel = order_type`.
  - abandoned_carts → `type: "cart_abandoned"`, `external_id: "cart_<id>"`, `value: subtotal`, `metadata.channel = order_type`.
  - `customer_external_id` derivado do mesmo hash (ou `cust_anon` se sem telefone).

Privacidade: nenhum CPF/email/telefone/endereço/payload de pagamento sai no JSON. Apenas `display_name` parcial e identificadores hashed.

### 2. Rate limit + erros
- Adicionar Map em memória `rateLimitByKey: { keyId → number[] }` com janela de 5 min.
- Se >20 chamadas em 5 min para a mesma key → `429 { error: "rate_limited" }`.
- Mantém `401` para auth inválida; `200` com arrays vazios quando não há dados.

### 3. Cache
- Map em memória `cacheByKey: { keyId → { at, payload } }` com TTL 5 min, antes de rodar `buildSummary`.

### 4. Migração de índices (`supabase/migrations/<ts>_app_context_indexes.sql`)
- `CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON public.orders (restaurant_id, created_at DESC);`
- `CREATE INDEX IF NOT EXISTS idx_orders_restaurant_phone_created ON public.orders (restaurant_id, customer_phone, created_at DESC) WHERE customer_phone IS NOT NULL;`
- `CREATE INDEX IF NOT EXISTS idx_abandoned_carts_restaurant_created ON public.abandoned_carts (restaurant_id, created_at DESC);`

(Não há tabela `customers`; o índice equivalente pedido fica representado pelo composto em `orders`.)

### 5. Sem mudanças necessárias em
- `external_api_keys` (já cobre os campos pedidos; `revoked_at IS NULL` = "active").
- UI `IntegrationsMarketizeCard` (já gera/revoga e mostra a key uma única vez).
- `supabase/config.toml` (função já com `verify_jwt = false`).

## Após implementar — entrego no chat
1. **URL pública:** `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/app-context`
   (formato `<project>.functions.supabase.co/app-context` não é o padrão deste projeto; o domínio canônico das edge functions aqui é `…/functions/v1/<name>`.)
2. **Chave de teste:** gerada por você na tela **Configurações do Restaurante → Integrações → "Gerar API key para Marketize"** (a key só pode ser exibida no momento da criação; nem o backend nem eu temos como recuperá-la depois). Eu te indico o caminho exato e, se quiser, deixo o card já aberto.
3. **Curl de validação:** após você colar a key aqui, eu rodo via `supabase--curl_edge_functions` e te mostro o JSON real para validar o contrato antes de conectar no Marketize.

## Observação sobre o contrato
Confirmando as duas decisões implícitas (sigo assim salvo objeção):
- "menus ativos" = categorias ativas do restaurante (não existe tabela `menus`).
- `external_id` de cliente vem de hash determinístico do telefone, já que não há tabela `customers` com id próprio — mantém estabilidade entre chamadas sem expor PII.
