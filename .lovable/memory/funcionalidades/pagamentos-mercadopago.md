---
name: Pagamentos Mercado Pago
description: DESATIVADO. Integração MP (PIX/Cartão Brick) removida do checkout — pagamento agora é 100% offline (na entrega/retirada). Código preservado para reativação futura.
type: feature
---
# Pagamentos via Mercado Pago — DESATIVADO

> **Status atual:** Integração **desativada** no checkout do cliente. O fluxo agora é 100% offline (PIX, Dinheiro ou Cartão pagos na entrega/retirada). Veja `mem://funcionalidades/fluxo-de-checkout`.
>
> **Motivo:** Mesmo após otimizações, o homologador do MP ficou em 75/100 e os pagamentos com cartão tinham alta taxa de recusa (`cc_rejected_high_risk` etc), gerando atrito desnecessário. Decisão: simplificar o checkout e deixar split de pagamento / gateway pra fase futura.
>
> **O que foi mantido (caso queira reativar):**
> - Edge functions `mercadopago-create-pix-payment`, `mercadopago-create-card-token-payment`, `mercadopago-webhook`, `mercadopago-check-payment`, `mercadopago-public-key` continuam deployadas mas órfãs (não são chamadas).
> - Páginas `src/pages/PixPayment.tsx` e `src/pages/CardPayment.tsx` continuam no repo mas **não estão roteadas** (rotas removidas em `src/App.tsx`).
> - Tabelas `mp_webhooks_log`, `card_payment_attempts` e colunas `orders.mp_payment_id` / `orders.mp_preference_id` continuam no schema (sem migration de remoção).
> - Script `security.js` do MP foi removido do `index.html`.
>
> **Pra reativar:** restaurar as rotas em `src/App.tsx`, restaurar o bloco de redirect para `/pagamento/:orderId` e `/pagamento-cartao/:orderId` em `src/pages/Checkout.tsx`, e re-adicionar `<script src="https://www.mercadopago.com/v2/security.js" view="checkout">` no `index.html`.

## Documentação histórica (referência)

Arquitetura quando estava ativo: Checkout Transparente, PIX direto via `/v1/payments`, Card Brick (tokenização client-side) via `/v1/payments`. Webhook com HMAC opcional. Device fingerprinting via `MP_DEVICE_SESSION_ID`.

Secrets que ficaram setados: `MERCADOPAGO_PUBLIC_KEY`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_ENVIRONMENT`, `MERCADOPAGO_WEBHOOK_SECRET`.
