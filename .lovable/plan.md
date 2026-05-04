# Integração Marketize (API de contexto)

Expor um endpoint público autenticado por API key que devolve um resumo agregado (últimos 30 dias) do restaurante para a IA da Marketize consumir.

## 1. Migration — `external_api_keys`

Cria a tabela exatamente como solicitado:

- Colunas: `id`, `restaurant_id` (FK → `restaurants` ON DELETE CASCADE), `owner_id`, `name` (default `'Marketize'`), `key_hash` (UNIQUE), `key_prefix`, `scopes` (default `ARRAY['read:summary']`), `last_used_at`, `revoked_at`, `created_at`.
- RLS habilitado com policy `owners manage own keys` (`auth.uid() = owner_id`, FOR ALL).
- Índice `idx_external_api_keys_hash` em `key_hash`.

Observação: a edge function usará service role e ignora RLS para o lookup da key.

## 2. Edge Function pública `app-context`

Arquivo: `supabase/functions/app-context/index.ts` + bloco `[functions.app-context] verify_jwt = false` em `supabase/config.toml`.

Fluxo:
1. CORS + handle OPTIONS.
2. Lê `Authorization: Bearer <key>`. Faz `SHA-256(key)` (Web Crypto, hex).
3. Busca em `external_api_keys` por `key_hash`. Se não achar ou `revoked_at IS NOT NULL` → `401`.
4. `update last_used_at = now()` (fire-and-forget).
5. Carrega `restaurant_id` e roda `buildSummary(restaurantId)`.
6. Retorna `{ app: "menutize", generated_at, summary }`.

### `buildSummary(restaurantId)` — agregados (últimos 30 dias)

Janela: `created_at >= now() - interval '30 days'`. "Concluído/pago" considera `status IN ('delivered','completed','ready')` E/OU `payment_status = 'paid'` (faremos receita por `paid_at` quando disponível, fallback `payment_status='paid'` ou status concluído — adaptado aos enums existentes).

Saída (apenas agregados — sem PII):

- **restaurant**: `name, slug, description, working_hours, delivery_mode, minimum_order_value, loyalty_enabled, payment_methods`.
- **orders_30d**:
  - `total_orders`
  - `revenue_total` (soma `total_amount` dos pagos/concluídos)
  - `average_ticket`
  - `orders_by_type` (`delivery|pickup|dine_in`)
  - `orders_by_payment` (group by `payment_method`)
  - `peak_hours` (top 3 — `extract(hour from created_at)`)
  - `peak_weekdays` (top 3 — `extract(dow ...)`)
  - `new_vs_returning`: distinct `customer_phone` cujo primeiro pedido caiu na janela vs anteriores. **Apenas contagens** — telefone nunca sai do servidor.
- **menu**:
  - `total_products`, `active_categories` (distinct `category_id` em produtos `is_active=true`)
  - `top_5_selling`: percorre `items` JSONB dos pedidos da janela e soma quantidades por `product_id` → devolve `{name, quantity}`
  - `products_on_sale` (count `is_on_sale=true`)
  - `featured_count` (count `is_featured=true`)
- **abandoned_carts_30d**:
  - `abandoned_count`, `abandoned_value_total` (soma `subtotal`), `recovery_rate` (`recovered=true / total`)
- **coupons**:
  - `active_coupons_count` (`is_active=true` e não expirados)
  - `total_redemptions_30d` (soma `used_count` em cupons criados na janela)
- **loyalty** (se `loyalty_enabled`): `loyalty_orders_required`, `loyalty_discount_type`, `loyalty_discount_value`.

**Sem PII**: nunca retorna nome, telefone, CPF, email ou endereço de cliente.

## 3. UI — "Integrações Marketize"

Adicionar **aba "Integrações"** em `src/pages/admin/Restaurant.tsx` (Configurações), além de criar:

- `src/hooks/useExternalApiKeys.ts` — list/create/revoke via Supabase client.
- `src/components/admin/IntegrationsMarketizeCard.tsx` — card com:
  - Botão **"Gerar API key para Marketize"**:
    1. Gera `mktz_` + `crypto.randomUUID().replace(/-/g,'')`.
    2. Calcula SHA-256 hex no browser (Web Crypto).
    3. `insert` em `external_api_keys` com `key_hash`, `key_prefix = key.slice(0,10)`, `owner_id = auth.uid()`, `restaurant_id`.
    4. Abre modal mostrando a key uma única vez, com botão **Copiar** e aviso destacado: *"Anote agora — a chave não será exibida novamente."*
  - **Lista de keys**: `key_prefix•••••`, `created_at`, `last_used_at`, status (Ativa/Revogada) e botão **Revogar** (`update revoked_at = now()`).
  - **Bloco de instruções** com:
    - Texto: *"Cole essa chave em Marketize → Configurações → Meus apps → Conectar Menutize."*
    - **URL base**: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1`
    - **Endpoint**: `GET /app-context` com header `Authorization: Bearer <sua_key>`
    - Snippet `curl` pronto para copiar.

Permissões: a tabela tem RLS por `owner_id`, então só o dono enxerga/cria/revoga as próprias keys. A aba só aparece quando há `restaurant?.id` e o usuário é admin (padrão das outras abas).

## Detalhes técnicos

- **Hash**: SHA-256 hex (Web Crypto no client e no edge — `crypto.subtle.digest`). Mesmo algoritmo dos dois lados garante o lookup determinístico.
- **Service role na função**: necessário para ler a key (bypass RLS) e para agregar dados de qualquer restaurant_id sem sessão de usuário. Apenas leitura + update de `last_used_at`.
- **Performance**: uma query por bloco (orders, products, abandoned, coupons, restaurant). Top-selling calculado em memória sobre os pedidos da janela (suficiente para 30 dias).
- **CORS**: `Access-Control-Allow-Origin: *` para permitir chamadas do app Marketize.

## Entregáveis finais (ao concluir)

- **URL base das functions**: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1`
- **Endpoint**: `GET https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/app-context`
- **Tela para gerar a key**: `/admin/restaurant?tab=integracoes` (aba "Integrações" dentro de Configurações).

## Arquivos

- `supabase/migrations/<timestamp>_external_api_keys.sql` (novo)
- `supabase/functions/app-context/index.ts` (novo)
- `supabase/config.toml` (adicionar bloco `[functions.app-context] verify_jwt = false`)
- `src/hooks/useExternalApiKeys.ts` (novo)
- `src/components/admin/IntegrationsMarketizeCard.tsx` (novo)
- `src/pages/admin/Restaurant.tsx` (adicionar aba "Integrações")
