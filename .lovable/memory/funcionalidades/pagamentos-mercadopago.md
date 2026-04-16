---
name: Pagamentos Mercado Pago
description: Migração Asaas → Mercado Pago. Edge Functions MP para PIX (direto) e cartão (Checkout Pro/preferência). Webhook com validação HMAC opcional.
type: feature
---
# Pagamentos via Mercado Pago

## Arquitetura
- **Gateway atual:** Mercado Pago (substituiu Asaas).
- Colunas Asaas (`asaas_payment_id`, `asaas_customer_id`) **mantidas no schema** para não quebrar pedidos antigos. Não usar em código novo.
- Colunas MP: `orders.mp_payment_id`, `orders.mp_preference_id`.
- Tabela de auditoria: `mp_webhooks_log` (espelho da `payment_webhooks_log`).

## Edge Functions
Todas com `verify_jwt = false` em `supabase/config.toml`:

| Function | Uso |
|---|---|
| `mercadopago-create-pix-payment` | Cria pagamento PIX direto via `/v1/payments`, retorna `qr_code` + `qr_code_base64`. Exige CPF válido. |
| `mercadopago-create-card-payment` | Cria preferência via `/checkout/preferences` (Checkout Pro), retorna `init_point` (URL hospedada). |
| `mercadopago-check-payment` | Polling de status. PIX consulta `/v1/payments/{id}`, cartão usa `/v1/payments/search?external_reference=`. |
| `mercadopago-webhook` | Recebe notificações MP, valida HMAC se `MERCADOPAGO_WEBHOOK_SECRET` setado, atualiza `orders` e loga em `mp_webhooks_log`. |

## Secrets necessários
- `MERCADOPAGO_PUBLIC_KEY` — TEST-... ou APP_USR-... (frontend Bricks futuro)
- `MERCADOPAGO_ACCESS_TOKEN` — TEST-APP_USR-... ou APP_USR-... (backend)
- `MERCADOPAGO_ENVIRONMENT` — `sandbox` ou `production`
- `MERCADOPAGO_WEBHOOK_SECRET` — opcional, HMAC SHA-256 signing key (cadastra após deploy do webhook)

## Mapeamento status MP → payment_status
- `approved` → `paid` + order `confirmed` + `paid_at`
- `rejected` / `cancelled` → `failed` + order `cancelled`
- `refunded` / `charged_back` → `refunded`
- `pending` / `in_process` / `authorized` → `awaiting_payment`

## Fluxo cliente
1. Checkout chama `mercadopago-create-pix-payment` ou `mercadopago-create-card-payment`.
2. PIX → redireciona pra `/menu/:slug/pagamento/:orderId` (mostra QR Code, polling via check-payment a cada 4s).
3. Cartão → abre `init_point` em nova aba, navega pro tracking `/menu/:slug/pedido/:orderId` (Realtime detecta pagamento).

## Webhook
URL pública: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/mercadopago-webhook`
Cadastrar no painel MP em: Suas integrações → App → Webhooks → eventos `payment`.
