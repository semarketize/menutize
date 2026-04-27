---
name: Split de pagamentos Pagar.me (1,5%)
description: Como funciona o split entre restaurante e Menutize, taxa padrão 1,5%, guardas e bloqueios quando o recipient não está apto
type: feature
---

## Fluxo do dinheiro (compra de R$ 100 no crédito)

```
Cliente paga R$ 100,00
   ↓
Pagar.me (master account configurada via PAGARME_SECRET_KEY)
   ├─ Split → recipient do restaurante: R$ 98,50  (liable=true, paga taxa do gateway)
   └─ Split → MASTER (Menutize): R$ 1,50           (liable=false)

Taxa do gateway (~3,99% no crédito) é debitada do restaurante:
   Líquido real do restaurante ≈ R$ 94,51
   Líquido da Menutize         = R$ 1,50

Liquidação: D+1 (PIX/débito) ou D+30 (crédito)
```

## Configuração canônica

- `restaurant_payment_settings.platform_fee_percentage` default: **1.5** (`%`)
- `restaurant_payment_settings.platform_fee_fixed_amount` default: **0** (R$)
- Secret obrigatório: `PAGARME_MASTER_RECIPIENT_ID` (recipient da Menutize)

## Guardas no `buildSplit` (pagarme-create-pix-payment, pagarme-create-card-token-payment)

Split só é enviado quando TODAS as condições abaixo são verdadeiras:

1. `recipient.external_recipient_id` existe
2. `PAGARME_MASTER_RECIPIENT_ID` configurado
3. `settings.onboarding_status === 'approved'`
4. `settings.payment_online_enabled === true`
5. `platform_fee_percentage > 0` (caso contrário cai em `{ applied: false, reason: 'fee_zero' }`)

Se qualquer condição falha, o pagamento sai SEM split → valor cheio cai na master.

## Bloqueio de checkout (defesa em profundidade)

As funções `pagarme-create-pix-payment` e `pagarme-create-card-token-payment` agora **rejeitam** a cobrança com erro 400/throw quando:
- `settings.onboarding_status !== 'approved'`, OU
- `recipient.external_recipient_id` ausente

Mensagem ao cliente: "Pagamento online indisponível: a conta de recebimento ainda não foi aprovada pela Pagar.me." Use pagamento na entrega.

## Defesa contra fee=0 nas funções de vinculação

`pagarme-link-recipient` e `pagarme-create-recipient` aplicam `Math.max(existing, accepted_fees, 1.5)` ao gravar `platform_fee_percentage` para garantir que registros pré-criados zerados não passem despercebidos.

## UI

`src/components/admin/PaymentSettingsPanel.tsx` exibe alerta vermelho com botão "Restaurar 1,5%" quando `platform_fee_percentage = 0` e onboarding está aprovado.

## Reparo retroativo (não automatizado)

Pagamentos antigos com `split_snapshot.applied = false` ficaram 100% na master. Para repassar ao lojista é necessário transferência manual via API Pagar.me (`POST /transfers`) ou PIX externo. Não há job automático.
