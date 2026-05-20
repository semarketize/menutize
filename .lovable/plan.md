# Endurecer segurança: CORS, validação e auditoria

Aplicar as 4 frentes pendentes do audit em ondas pequenas.

## Onda 1 — CORS restrito (crítico)

- Criar `supabase/functions/_shared/cors.ts` com:
  - `ALLOWED_ORIGINS` (published + custom domain + preview + localhost + regex `*.lovable.app` para previews dinâmicas)
  - `getCorsHeaders(req)` — devolve origin se permitida, caso contrário omite o header (browsers bloqueiam)
  - `corsPreflight(req)` — atalho para responder OPTIONS
- Substituir em **todas** as ~40 edge functions o bloco fixo `"Access-Control-Allow-Origin": "*"` por `getCorsHeaders(req)`, incluindo respostas de erro.
- Webhooks (`*-webhook`, `zapi-webhook`) também passam a usar o helper — chamadas server-to-server não dependem de CORS, então nada quebra; ganho é bloquear browsers maliciosos.

## Onda 2 — Validação Zod nas funções com input livre

Adicionar `zod` (via `npm:zod@3`) e schemas em:
- `admin-users` (create/update/delete user payload)
- `whatsapp-send` (`to_phone`, `message`, `image_url`, `caption`, ids)
- `generate-description` (`name`, `price`, `category`, `briefing`)
- `verify-waiter-code` (`code`, `restaurant_id`)
- `search-orders-by-phone` (`restaurant_id`, `digits`)
- `chargeback-export` (filtros e ids)

Resposta 400 com `error: parsed.error.flatten()` quando inválido.

## Onda 3 — Audit log de ações sensíveis

Nova tabela `public.audit_log`:

| coluna | tipo |
| --- | --- |
| actor_user_id | uuid |
| actor_role | text |
| restaurant_id | uuid (nullable) |
| action | text |
| target_type | text |
| target_id | text |
| metadata | jsonb |
| ip | text |
| user_agent | text |
| created_at | timestamptz default now() |

RLS: leitura apenas `super_admin` e dono do restaurante (quando `restaurant_id` for do owner). Insert apenas via service role (edge functions).

Funções que escrevem no audit log:
- `admin-users` (create/disable/delete user, role change)
- `pagarme-replay-webhooks`
- `pagarme-withdraw`
- `whatsapp-disconnect` / `whatsapp-direct-connect`
- `chargeback-export`
- `superadmin-payments-summary` (somente quando exporta)

## Onda 4 — Sessão / "sair de todos os dispositivos"

- Em `src/contexts/AuthContext.tsx`, expor `signOutEverywhere()` que chama `supabase.auth.signOut({ scope: 'global' })`.
- Adicionar botão "Sair de todos os dispositivos" no `src/pages/admin/Profile.tsx`.
- Manter `autoRefreshToken: true` e `persistSession: true` (necessários para a UX atual).

## Fora de escopo (memo)

- Rate limiting: o ambiente Lovable não tem primitiva confiável; será tratado quando houver infra dedicada. Apenas as funções que falam com gateways externos continuam repassando 429 do upstream.
- Mascaramento de PII em views públicas: já feito em iterações anteriores; nada novo aqui.

## Notas técnicas

- Não alterar `src/integrations/supabase/client.ts`, `types.ts` ou `.env`.
- `supabase/config.toml` não muda — `verify_jwt` permanece como hoje.
- Migration única para criar `audit_log` + policies + índice em `(restaurant_id, created_at desc)`.
- Após Onda 1, rodar `tsc` é desnecessário (apenas Deno), mas garantir que `corsHeaders` antigos sejam removidos para não causar `duplicate identifier`.