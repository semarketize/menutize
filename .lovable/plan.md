# 🔍 Auditoria completa — Split de pagamentos Pagar.me

Fiz um varredura linha a linha das 18 edge functions Pagar.me, das tabelas `restaurant_payment_settings`, `restaurant_payment_recipients`, `payment_transactions` e `orders`, e cruzei tudo com os 7 pagamentos reais já feitos pelo Menutize. Abaixo está **o que está certo**, **o que está errado** e **um plano de correção** ordenado por criticidade.

---

## ✅ O que está funcionando


| Item                                                                                               | Status |
| -------------------------------------------------------------------------------------------------- | ------ |
| Master recipient configurado (`PAGARME_MASTER_RECIPIENT_ID`)                                       | ✅      |
| Webhook valida assinatura HMAC e tem fallback `ALLOW_UNSIGNED`                                     | ✅      |
| Backfill 1,5% rodou — `platform_fee_percentage = 1.50` no Menutize                                 | ✅      |
| Default da coluna trocado para `1.5`                                                               | ✅      |
| Reconciliador (`pagarme-reconcile`) varre divergências e atualiza saldo                            | ✅      |
| Saque automático (`pagarme-auto-withdraw-cron`) está plumbed                                       | ✅      |
| Cálculo do split em si está matematicamente correto (`merchant + platform = total`)                | ✅      |
| Liability correta: `liable=true, charge_processing_fee=true` no merchant; `liable=false` na master | ✅      |


---

## 🚨 Inconsistências encontradas (em ordem de criticidade)

### 🔴 #1 — CRÍTICO: divergência entre "pode transacionar" e "pode aplicar split"

A regra da Pagar.me é clara (e o `pagarme-link-recipient` documenta corretamente):

> `**registration` / `affiliation**`: pode transacionar, NÃO pode sacar.
> `**active**`: pode tudo.

Mas no `buildSplit` (linhas 108-114 de `pagarme-create-pix-payment` e 317-323 de `pagarme-create-card-token-payment`) a guarda exige:

```ts
if (settings?.onboarding_status !== "approved" || ...) {
  return { splits: [], snapshot: { applied: false }, ... };
}
```

E o `pagarme-link-recipient` só seta `onboarding_status = "approved"` quando o status é `**active**` (linha 195). Quando está em `affiliation`, fica como `in_review`.

**Consequência prática:** Se o cliente vincula um recipient em `affiliation`, ele:

- ✅ Pode receber pagamentos (pela Pagar.me)
- ❌ Mas o split **não é enviado** (porque `onboarding_status !== 'approved'`)
- ❌ Resultado: 100% do dinheiro cai na conta master, exatamente o que aconteceu no caso real

**Por que o Menutize entrou como `approved`?** Porque o webhook `recipient.status_changed` em algum momento marcou como `active` (linha 447-462 do webhook), mas depois a Pagar.me reverteu para `affiliation` (vide `status_history`: `from: "active", to: "affiliation"` em 24/abr 19:59). O `onboarding_status` ficou travado em `approved` mesmo assim, o que é correto para permitir transacionar — mas evidencia que a guarda está olhando para o sinal errado.

**Correção:** As guardas em `buildSplit` e no checkout devem usar `recipient_metadata.can_transact` (que segue a regra real da Pagar.me) ao invés de `onboarding_status === 'approved'`.

---

### 🔴 #2 — CRÍTICO: ainda há 7 transações com `fee_zero` no histórico

```
total | with_split | fee_zero
------+------------+---------
   7  |     0      |    7
```

O backfill corrigiu **a configuração futura**, mas as 7 transações já feitas continuam marcadas como `applied: false, reason: fee_zero`. Mais grave: nenhuma transação posterior à correção foi processada ainda (o restaurante voltou para `affiliation` em 24/abr e desde então o checkout está bloqueado pela guarda do item #1).

Precisamos:

- Documentar de forma clara que esses R$ 5 estão na conta master
- Adicionar uma nova função admin `pagarme-repair-split-transaction` para repassar manualmente (já estava no plano antigo como opcional)

---

### 🟠 ALTO #3 — `gateway_fee_amount` sempre = 0

Em **todas** as 6 escritas de `payment_transactions` (criação PIX, criação cartão, webhook, reconcile), o campo `gateway_fee_amount` é hardcoded como `0`. O webhook recebe o `last_transaction.fee` da Pagar.me mas não salva.

**Consequência:** O dashboard financeiro do lojista mostra "líquido = bruto − taxa plataforma", mas o líquido real é menor (tem a taxa Pagar.me debitada via `liable: true`). Isso causa **divergência entre o saldo exibido na nossa UI e o saldo real na Pagar.me**.

**Correção:** Extrair `charge.last_transaction.fee` (em centavos) no webhook e nos handlers de criação, persistir em `gateway_fee_amount`, e recalcular `amount_net = amount_gross − platform_fee_amount − gateway_fee_amount`.

---

### 🟠 ALTO #4 — Faltam guardas para saldo insuficiente para cobrir o split

`buildSplit` calcula `merchantAmount = max(0, total − platformFee)`. Se por engano `platform_fee_percentage` for definido como, digamos, 105%, o merchant fica com 0 e a Pagar.me rejeita o pedido com erro confuso. Pior: se o admin colocar 100%, vai 100% para a master sem aviso.

**Correção:** Adicionar guarda `if (pct > 50) throw "Taxa da plataforma muito alta"` e validar no painel.

---

### 🟡 MÉDIO #5 — Webhook de recipient pode "downgrade-ar" `onboarding_status` para `rejected` indevidamente

Quando o Pagar.me envia `recipient.status_changed` com `inactive` ou `suspended`, o webhook (linha 474-492) marca `onboarding_status = "rejected"` e desliga `payment_online_enabled`. Mas se foi só uma suspensão temporária e o status volta para `active`, a UI vai mostrar "rejeitado" até o próximo webhook chegar.

Mais grave: **não há um caminho de "approved" → "in_review"** quando o recipient cai de `active` para `affiliation` (foi exatamente o que aconteceu com o Menutize). O `onboarding_status` ficou `approved` mas o recipient não estava mais 100% ok. Hoje isso só não causa bug porque a guarda do split olha pelo sinal errado (item #1).

**Correção:** Quando o webhook recebe `affiliation`/`registration`, o `onboarding_status` deve ir para `in_review` (mantendo `payment_online_enabled` se já estava, porque pode transacionar). O sinal de "split aplicado" passa a ser `recipient_status === 'active'` ou `recipient_metadata.can_transact === true`.

---

### 🟡 MÉDIO #6 — `pagarme-create-recipient` não chama `pagarme-sync-recipient` após criar

A `create-recipient` cria a conta na Pagar.me e marca local como `in_review`. Quando o Pagar.me aprova depois (passa para `active`), depende do webhook chegar OU de um `pagarme-sync-recipient` ser chamado manualmente. Não há polling proativo nem retry agendado.

**Correção:** Disparar `pagarme-sync-recipient` 5 min, 1h e 24h após a criação (via job ou direto no `pagarme-auto-withdraw-cron` que já roda diariamente, expandindo escopo).

---

### 🟢 BAIXO #7 — `card_payment_attempts` e `payment_transactions` duplicam dados

Toda transação de cartão grava em **duas** tabelas: `card_payment_attempts` (para retentativas e debug) e `payment_transactions` (canônica). PIX só grava na segunda. Não é bug — é só inconsistência arquitetural. Documentar ou unificar (não bloqueante).

---

### 🟢 BAIXO #8 — `pagarme-check-payment` não atualiza `split_snapshot`

A função de polling manual (`pagarme-check-payment`) atualiza status, mas se o split foi aplicado depois (raro), não captura. Aceitável porque o webhook é a fonte de verdade.

---

## 🛠️ Plano de correção (escopo de 1 sprint)

### Etapa A — Corrigir os sinais de split (item #1, mais urgente)

**A.1.** Em `pagarme-create-pix-payment/index.ts` e `pagarme-create-card-token-payment/index.ts`, mudar a guarda de `buildSplit` e a guarda de bloqueio de checkout para usar:

```ts
const canTransact =
  recipient?.recipient_metadata?.can_transact === true ||
  ["active", "registration", "affiliation"].includes(recipient?.recipient_status);

const canApplySplit = canTransact && !!recipient?.external_recipient_id;
```

E o bloqueio de checkout passa a ser:

```ts
if (!canTransact || !recipient?.external_recipient_id) {
  return { error: "Pagamento online indisponível: conta de recebimento ainda não pode transacionar." };
}
```

Isso permite que restaurantes em `affiliation` recebam pagamentos COM split (que é o comportamento documentado da Pagar.me).

**A.2.** Mensagem de erro humanizada por situação:

- `affiliation`/`registration` → "conta em análise, mas pode receber" → permitir transacionar
- `refused`/`blocked`/`suspended`/`inactive` → bloquear
- Sem `external_recipient_id` → bloquear
- Sem `PAGARME_MASTER_RECIPIENT_ID` → bloquear (erro de config)

---

### Etapa B — Persistir `gateway_fee_amount` real (item #3)

**B.1.** No `pagarme-webhook` (handler de cobrança), extrair `charge.last_transaction.fee` e atualizar `payment_transactions.gateway_fee_amount = fee/100`. Recalcular `amount_net = amount_gross − platform_fee_amount − gateway_fee_amount`.

**B.2.** Mesma extração em `pagarme-create-card-token-payment` quando o pagamento é capturado na hora (auth_and_capture retorna `fee` direto).

**B.3.** No reconciliador, sincronizar `gateway_fee_amount` quando consultar o `/orders/:id`.

**B.4.** Adicionar coluna `provider_fee_breakdown jsonb` em `payment_transactions` para persistir o detalhamento (acquirer fee, antifraude fee, etc.) — útil pra auditoria.

---

### Etapa C — Validações e guardas defensivas (item #4)

**C.1.** Em `buildSplit`, adicionar:

```ts
if (pct < 0 || pct > 50) {
  throw new Error(`Configuração inválida: platform_fee_percentage = ${pct}% fora do intervalo permitido (0–50%).`);
}
```

**C.2.** No painel UI (`PaymentSettingsPanel.tsx`), bloquear input < 0 ou > 50 com `min`/`max` e validação síncrona antes de salvar.

**C.3.** Migration: adicionar CHECK constraint via trigger validador (não usar CHECK puro porque o teto pode mudar):

```sql
CREATE OR REPLACE FUNCTION validate_platform_fee()
RETURNS trigger AS $$
BEGIN
  IF NEW.platform_fee_percentage < 0 OR NEW.platform_fee_percentage > 50 THEN
    RAISE EXCEPTION 'platform_fee_percentage deve estar entre 0 e 50';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

---

### Etapa D — Webhook de recipient mais granular (item #5)

**D.1.** Em `pagarme-webhook` `handleAccountEvent`, ao receber transição:

- `* → active` → `onboarding_status = 'approved'` (já existe, manter)
- `active → affiliation/registration` → `onboarding_status = 'in_review'`, mantém `payment_online_enabled` (cliente pode continuar vendendo)
- `* → refused/blocked/suspended/inactive` → `onboarding_status = 'rejected'`, desliga online (já existe)
- `affiliation → registration` ou vice-versa → manter `in_review`, atualizar `status_reason`

**D.2.** Notificações segmentadas:

- `active`: "🎉 Conta aprovada — pode sacar!"
- `affiliation`: "⏳ Conta em análise final — você já pode receber, saques liberados em até 72h"
- `refused`/`blocked`: alerta vermelho

---

### Etapa E — Sync proativo pós-criação (item #6)

**E.1.** Estender `pagarme-auto-withdraw-cron` (que já roda diário) para também:

- Listar todos os recipients com `recipient_status IN ('registration', 'affiliation', 'under_review')` e que foram criados há < 7 dias
- Chamar `pagarme-sync-recipient` para cada um
- Logar em `pagarme_reconciliation_runs` (reaproveitando)

**E.2.** No fim do `pagarme-create-recipient`, disparar `pagarme-sync-recipient` em paralelo (fire-and-forget) para puxar o status verdadeiro imediatamente após a criação.

---

### Etapa F — Reparo retroativo das 7 transações órfãs (item #2)

**F.1.** Nova edge function `pagarme-repair-split-transaction`:

- Body: `{ transaction_id }`
- Auth: super_admin only
- Lógica:
  1. Carrega a `payment_transactions`, valida que `split_snapshot.applied = false`
  2. Busca recipient ativo do restaurante
  3. Faz `POST /transfers` na Pagar.me da master para o recipient (valor = `amount_gross - 1.5%`)
  4. Atualiza `split_snapshot = { applied: true, repaired_manually: true, transfer_id, ... }`
  5. Atualiza `amount_net` e `platform_fee_amount`

**F.2.** UI de admin (em `SuperPaymentTransactions.tsx`): botão "Reparar split" visível quando `split_snapshot.applied = false` e transaction_status = 'paid'.

---

### Etapa G — Testes E2E e documentação

**G.1.** Estender `pagarme-e2e-test/index.ts` com:

- Cenário: recipient em `affiliation` → split deve ser aplicado (regressão do item #1)
- Cenário: `platform_fee_percentage = 0` → erro claro (item #4)
- Cenário: webhook `recipient.affiliation` após `active` → settings → `in_review`, online continua ON (item #5)

**G.2.** Atualizar `.lovable/memory/funcionalidades/split-pagamentos-pagarme.md` com a nova lógica (`can_transact` é o sinal-fonte, não `onboarding_status`).

**G.3.** Criar `src/docs/como-funciona-split-pagamentos.ts` (já estava planejado) com explicação para o time/clientes:

- Diferença entre "pode transacionar" e "pode sacar"
- Status da Pagar.me: `registration`, `affiliation`, `active`
- Quem paga taxa de gateway
- Onde o dinheiro está em cada estado
- Prazo de liquidação (D+1 PIX, D+30 crédito)

---

## 📋 Arquivos que serão alterados

### Edge functions

- 🔧 `supabase/functions/pagarme-create-pix-payment/index.ts` (guarda + buildSplit)
- 🔧 `supabase/functions/pagarme-create-card-token-payment/index.ts` (guarda + buildSplit + extrair fee)
- 🔧 `supabase/functions/pagarme-webhook/index.ts` (gateway_fee + recipient downgrade)
- 🔧 `supabase/functions/pagarme-reconcile/index.ts` (gateway_fee no sync)
- 🔧 `supabase/functions/pagarme-create-recipient/index.ts` (disparar sync no fim)
- 🔧 `supabase/functions/pagarme-auto-withdraw-cron/index.ts` (varrer recipients pendentes)
- 🔧 `supabase/functions/pagarme-e2e-test/index.ts` (novos cenários)
- ➕ `supabase/functions/pagarme-repair-split-transaction/index.ts` (nova)

### Banco

- ➕ Nova migration: trigger `validate_platform_fee` + coluna `provider_fee_breakdown`

### Frontend

- 🔧 `src/components/admin/PaymentSettingsPanel.tsx` (validação min/max + alerta affiliation)
- 🔧 `src/pages/superadmin/SuperPaymentTransactions.tsx` (botão "Reparar split")
- 🔧 `src/components/admin/payments/RecipientStatusCard.tsx` (UI clara para affiliation vs active)
- ➕ `src/docs/como-funciona-split-pagamentos.ts`

### Memória

- 🔧 `.lovable/memory/funcionalidades/split-pagamentos-pagarme.md`

---

## ⚠️ Notas importantes antes de aprovar

1. **Mudança de comportamento real**: Após a Etapa A, restaurantes em `affiliation` voltarão a receber pagamentos (que é o comportamento correto da Pagar.me). O Menutize voltará a transacionar com split aplicado.
2. **Os R$ 5 órfãos**: A Etapa F resolve via API. Se você preferir tratar manualmente (PIX externo da master para o lojista), pulamos a Etapa F e reduzimos o escopo. 
3. **gateway_fee_amount em transações antigas**: Não vou reprocessar histórico — só novas transações terão o valor correto. Se quiser backfill, é uma etapa H opcional (cara, varre todos os pedidos via API).
4. **Risco de regressão**: As mudanças são compatíveis (não quebram fluxo existente). O ponto mais sensível é a Etapa D (webhook), porque mexe em estado de onboarding. Vou cobrir com testes E2E antes de subir.

Quer que eu execute todas as etapas (A–G)? Ou alguma você prefere pular/adiar?