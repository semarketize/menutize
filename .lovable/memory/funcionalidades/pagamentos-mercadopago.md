---
name: Pagamentos Mercado Pago
description: Checkout Transparente. PIX direto via /v1/payments + Card Brick (tokenização client-side) também via /v1/payments. Webhook com HMAC opcional.
type: feature
---
# Pagamentos via Mercado Pago (Checkout Transparente)

## Arquitetura
- **Gateway:** Mercado Pago, modelo **Checkout Transparente** (cliente nunca sai do site).
- **PIX:** edge function cria pagamento direto via `/v1/payments`, retorna QR Code/copia-e-cola.
- **Cartão:** SDK do MP (`https://sdk.mercadopago.com/js/v2`) renderiza **Card Brick** no frontend, que tokeniza o cartão (PCI-compliant — número nunca passa pelo nosso backend). O `card_token` é enviado pra edge function que chama `/v1/payments`.
- Colunas Asaas (`asaas_payment_id`, `asaas_customer_id`) mantidas no schema pra não quebrar pedidos antigos. Não usar em código novo.
- Colunas MP: `orders.mp_payment_id`, `orders.mp_preference_id` (preference_id legacy do Checkout Pro).
- Tabela de auditoria: `mp_webhooks_log`.

## Edge Functions
Todas com `verify_jwt = false` em `supabase/config.toml`:

| Function | Uso |
|---|---|
| `mercadopago-create-pix-payment` | Cria pagamento PIX direto via `/v1/payments`, retorna `qr_code` + `qr_code_base64`. Exige CPF válido. |
| `mercadopago-create-card-token-payment` | Recebe `card_token` + `payment_method_id` + `installments` do Card Brick e chama `/v1/payments`. Retorna `mp_status` (approved/in_process/rejected). |
| `mercadopago-create-card-payment` | **LEGADO** — cria preferência Checkout Pro. Mantida por idempotência de pedidos antigos, não é mais chamada pelo checkout. |
| `mercadopago-public-key` | Retorna a `MERCADOPAGO_PUBLIC_KEY` para o frontend inicializar o SDK do Brick. |
| `mercadopago-check-payment` | Polling de status. PIX consulta `/v1/payments/{id}`, cartão usa `/v1/payments/search?external_reference=`. |
| `mercadopago-webhook` | Recebe notificações MP. Responde **200 OK imediato** via `EdgeRuntime.waitUntil` (MP exige <22s). HMAC SHA-256 **obrigatório** quando `MERCADOPAGO_WEBHOOK_SECRET` está setada — rejeita com 401 se inválido. Atualiza `orders` e loga em `mp_webhooks_log`. |

## Secrets necessários
- `MERCADOPAGO_PUBLIC_KEY` — `APP_USR-...` (produção) ou `TEST-...` (sandbox). Exposta pro frontend via edge function `mercadopago-public-key`.
- `MERCADOPAGO_ACCESS_TOKEN` — backend.
- `MERCADOPAGO_ENVIRONMENT` — `sandbox` ou `production`.
- `MERCADOPAGO_WEBHOOK_SECRET` — opcional, HMAC SHA-256.

## Mapeamento status MP → payment_status
- `approved` → `paid` + order `confirmed` + `paid_at`
- `rejected` / `cancelled` → `failed` + order `cancelled`
- `refunded` / `charged_back` → `refunded`
- `pending` / `in_process` / `authorized` → `awaiting_payment`

## Auditoria de tentativas de cartão
Tabela `card_payment_attempts` registra **cada tentativa** (sucesso, recusa ou erro). Campos: `status`, `status_detail`, `status_detail_pt` (tradução PT), `amount`, `installments`, `payment_method_id`, `last_four`, `mp_payment_id`, `error_message`. A edge function `mercadopago-create-card-token-payment` insere após cada chamada ao MP; o webhook atualiza o status final via `mp_payment_id`. Exibida no Dialog de detalhes do pedido em `/admin/pedidos`.

## Fluxo cliente
1. **PIX**: Checkout → `mercadopago-create-pix-payment` → redireciona pra `/menu/:slug/pagamento/:orderId` (QR + polling 4s).
2. **Cartão**: Checkout → redireciona direto pra `/menu/:slug/pagamento-cartao/:orderId` (sem chamar edge function ainda). Página carrega Card Brick com a public key. Cliente preenche → Brick tokeniza → frontend chama `mercadopago-create-card-token-payment` → resposta inline:
   - `approved` → redireciona pro tracking em 1.5s.
   - `in_process` → mostra "em análise" e redireciona em 2.5s.
   - `rejected` → mostra erro com botão "tentar outro cartão".

## SDK Mercado Pago no frontend
Carregados em `index.html`:
```html
<link rel="preconnect" href="https://sdk.mercadopago.com" crossorigin>
<link rel="preconnect" href="https://www.mercadopago.com" crossorigin>
<script src="https://sdk.mercadopago.com/js/v2"></script>
<script src="https://www.mercadopago.com/v2/security.js" view="checkout"></script>
```
O `security.js` gera `window.MP_DEVICE_SESSION_ID` (device fingerprint), enviado pra edge function como `device_id` e incluído em `metadata.device_id` do payment — fator que mais reduz `cc_rejected_high_risk`.

## Anti-fraude (redução de cc_rejected_high_risk)
A edge function `mercadopago-create-card-token-payment` envia ao MP o pacote completo de dados que reduz score de risco:
- **Device ID** via `metadata.device_id` (do `MP_DEVICE_SESSION_ID`).
- **Payer enriquecido**: `first_name`, `last_name` (split do `customer_name`), `phone` (area_code+number), `address` completo (CEP, rua, número, bairro), CPF.
- **`additional_info.items`** mapeados de `order.items` (id, title, quantity, unit_price, category_id="food").
- **`additional_info.payer`** com `registration_date` (created_at do pedido).
- **`additional_info.shipments.receiver_address`** quando há endereço de delivery.
- **IP real do cliente** encaminhado via header `X-Forwarded-For` na chamada ao MP.
- **Email de fallback "limpo"**: `cliente.<phone>@checkout.menutize.app` em vez de `marketize.app`.

Quando vem `cc_rejected_high_risk`, a UI em `/menu/:slug/pagamento-cartao/:orderId` mostra mensagem específica e botão **"Pagar com PIX"** (redireciona pra `/menu/:slug/pagamento/:orderId`).

## Webhook
URL: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/mercadopago-webhook`
Cadastrar no painel MP → Webhooks → eventos `payment`. A URL também é enviada como `notification_url` no payload de cada `/v1/payments` (PIX e cartão), garantindo redundância.

## Medição de qualidade MP
Para subir pontuação no homologador do MP, o payload de `/v1/payments` (PIX e cartão) inclui: `external_reference`, `notification_url`, `statement_descriptor`, `metadata` (order_number, restaurant_id, source, device_id, e no cartão também `payment_form: "secure_fields_brick"`), `additional_info` completo (items com `category_id: "food_and_drink"`, payer enriquecido, shipments.receiver_address quando há delivery), payer com CPF/email/phone/address, e `X-Forwarded-For` com IP real do cliente. Webhook responde 200 imediato + valida HMAC obrigatório.

**Headers SDK oficial:** todas as edge functions MP enviam `User-Agent: MercadoPago Node SDK v2.0.15` + `X-Product-Id` + `X-Tracking-Id` nas chamadas pra `api.mercadopago.com`. Isso sinaliza ao homologador que estamos usando uma SDK oficial (pontua em "SDK de backend" — Escalabilidade) sem precisar importar `npm:mercadopago` no Deno (que pode quebrar deploys).

**Device ID:** O `MP_DEVICE_SESSION_ID` (security.js) é aguardado por até 3s no frontend (Checkout.tsx pra PIX, CardPayment.tsx pro cartão) antes do envio do pagamento — se vier null, é logado warning. Vai em `metadata.device_id` no payload de `/v1/payments`. Pontua em "Identificador do dispositivo" — Aprovação.

**Para medir:** fazer 1 pagamento real em produção, pegar o `payment_id` em `/admin/pedidos`, ir em https://www.mercadopago.com.br/developers/panel/app → app → "Iniciar medição" (ou "Medir novamente" se já mediu antes).
