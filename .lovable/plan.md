## 🔍 Diagnóstico — Por que a taxa apareceu 0,0%

Investiguei o pagamento do "Menutize" no banco. O que aconteceu:

| Campo | Valor encontrado |
|---|---|
| `onboarding_status` | ✅ `approved` |
| `payment_online_enabled` | ✅ `true` |
| `external_recipient_id` | ✅ `re_cmod2m3iozfp00l9to6o5dpso` |
| **`platform_fee_percentage`** | ❌ **`0.00`** |
| `platform_fee_fixed_amount` | `0.00` |
| `split_snapshot` da transação | `{ applied: false, reason: "fee_zero" }` |

**A conta NÃO está como "afiliado bloqueado"** — ela está aprovada e ativa. O motivo real do split não ter sido aplicado é que **a coluna `platform_fee_percentage` está zerada** nas configurações deste restaurante.

### Por que isso aconteceu
A função `pagarme-link-recipient` (e a `pagarme-create-recipient`) só preenche `1.5%` quando o registro **ainda não existe**:
```ts
platform_fee_percentage: existingSettings?.platform_fee_percentage ?? (accepted_fees?.platform_pct ?? 1.5)
```
Como já havia uma linha em `restaurant_payment_settings` com `platform_fee_percentage = 0` (default da coluna), o `??` manteve o zero. A vinculação posterior **não sobrescreveu**.

### Como o split funciona (código `buildSplit` em `pagarme-create-pix-payment` e `pagarme-create-card-token-payment`)

```
total = R$ 5,00 (500 centavos)
platformFee = round(500 * 1.5/100 + 0*100) = 8 centavos = R$ 0,08
merchantAmount = 500 - 8 = 492 centavos = R$ 4,92

split enviado pra Pagar.me:
 ├─ recipient = recebedor do restaurante → R$ 4,92 (liable=true, paga taxa do gateway)
 └─ recipient = MASTER (Menutize) → R$ 0,08 (liable=false, não paga taxa)
```

Como `pct = 0`, o bloco `platformFeeAmount === 0` cai no early-return e o pagamento foi enviado **sem split** → a Pagar.me creditou os R$ 5,00 inteiros no recebedor master (porque a chave secreta usada é da conta master, e sem split o valor fica todo lá).

---

## 💰 Resumo de como vai funcionar quando estiver tudo ok

### Cenário de uma compra de R$ 100,00 com cartão de crédito

1. **Cliente paga R$ 100,00** no checkout do cardápio.
2. Plataforma envia split à Pagar.me:
   - Restaurante recebe **R$ 98,50** (R$ 100 − 1,5%)
   - Menutize (master) recebe **R$ 1,50**
3. **Taxa do gateway Pagar.me** (~3,99% no crédito à vista, varia por método) é debitada **do restaurante** (`liable: true, charge_processing_fee: true`).
   - Líquido real do restaurante ≈ R$ 98,50 − R$ 3,99 = **~R$ 94,51**
   - Líquido da Menutize: **R$ 1,50** (sem desconto de taxa do gateway, pois `liable: false`)
4. **D+30 (crédito)** ou **D+1 (PIX/débito)**: valores ficam disponíveis para saque.
5. Restaurante saca via `pagarme-withdraw` para a conta bancária dele cadastrada no onboarding.

### O que muda quando o status do restaurante NÃO está aprovado
Em `buildSplit` há quatro guardas; se qualquer uma falhar, o pagamento sai **sem split**:
- `merchantRecipientId` ausente → não tem recebedor cadastrado
- `PAGARME_MASTER_RECIPIENT_ID` ausente → secret não configurado
- `onboarding_status !== 'approved'` → KYC ainda em análise
- `payment_online_enabled = false` → admin desabilitou cobrança online

Quando isso ocorre, **o valor cai 100% na conta master da Menutize** (porque é a chave secreta usada). O restaurante **não recebe automaticamente** — seria preciso fazer transferência manual. Por isso o checkout deveria estar **bloqueado** quando o recebedor não está apto.

### ⚠️ Sobre os R$ 5 que já caíram na conta master
Como a transação foi processada SEM split (split_snapshot.applied=false), os R$ 5 ficaram na conta master da Menutize. **Não vão "migrar" automaticamente** para a conta do restaurante depois. Para corrigir retroativamente seria necessário:
- Fazer um `transfer` manual via API Pagar.me da conta master para o recipient do restaurante, OU
- Tratar como caso pontual e repassar via PIX externo.

---

## 🛠️ Plano de correção

### 1. Backfill: setar 1,5% nos restaurantes aprovados que estão zerados
Migration SQL:
```sql
UPDATE public.restaurant_payment_settings
SET platform_fee_percentage = 1.5,
    updated_at = now()
WHERE provider = 'pagarme'
  AND onboarding_status = 'approved'
  AND COALESCE(platform_fee_percentage, 0) = 0;
```

### 2. Mudar o default da coluna para 1.5
```sql
ALTER TABLE public.restaurant_payment_settings
  ALTER COLUMN platform_fee_percentage SET DEFAULT 1.5;
```
Assim, qualquer novo registro já nasce com 1,5%.

### 3. Forçar 1,5% mínimo na vinculação (defesa em profundidade)
Em `supabase/functions/pagarme-link-recipient/index.ts` e `pagarme-create-recipient/index.ts`, alterar:
```ts
// Antes:
platform_fee_percentage: existingSettings?.platform_fee_percentage ?? (accepted_fees?.platform_pct ?? 1.5),

// Depois (garante mínimo 1,5%):
platform_fee_percentage: Math.max(
  Number(existingSettings?.platform_fee_percentage ?? 0),
  Number(accepted_fees?.platform_pct ?? 1.5),
  1.5
),
```

### 4. Bloquear checkout quando recebedor não está apto
Adicionar guarda no início de `pagarme-create-pix-payment` e `pagarme-create-card-token-payment`:
```ts
if (settings?.onboarding_status !== 'approved' || !recipient?.external_recipient_id) {
  return jsonResponse({
    error: 'Pagamento online indisponível: a conta de recebimento do restaurante ainda não foi aprovada pela Pagar.me.'
  }, { status: 400 });
}
```
Isso evita que dinheiro continue caindo na conta master enquanto o restaurante não está apto a receber via split.

### 5. Painel UI — alerta visual quando fee está em 0%
Em `src/components/admin/PaymentSettingsPanel.tsx`, mostrar badge vermelho de aviso quando `platform_fee_percentage === 0` E `onboarding_status === 'approved'`, com botão "Restaurar 1,5% padrão".

### 6. Documentação para o time/clientes
Criar `src/docs/como-funciona-split-pagamentos.ts` (e `.lovable/memory/funcionalidades/split-pagamentos-pagarme.md`) explicando em linguagem clara:
- Fluxo do dinheiro (cliente → Pagar.me → split → recebedor + master)
- Quem paga taxa do gateway (sempre o lojista)
- Quanto a Menutize cobra (1,5%) e por que
- Prazo de liquidação (D+1 PIX/débito, D+30 crédito)
- O que acontece se a conta não estiver aprovada (bloqueio)

### 7. (Opcional) Endpoint admin para "reparar" transação sem split
Edge function `pagarme-repair-split-transaction` que, dado um `transaction_id`, faz `POST /transfers` na Pagar.me transferindo `merchant_amount` da conta master para o recipient do restaurante e atualiza `payment_transactions.split_snapshot`. Útil para tratar os R$ 5 já cobrados.

---

## 📝 Arquivos que serão alterados

- ➕ Nova migration SQL (backfill + default)
- 🔧 `supabase/functions/pagarme-link-recipient/index.ts`
- 🔧 `supabase/functions/pagarme-create-recipient/index.ts`
- 🔧 `supabase/functions/pagarme-create-pix-payment/index.ts` (guarda)
- 🔧 `supabase/functions/pagarme-create-card-token-payment/index.ts` (guarda)
- 🔧 `src/components/admin/PaymentSettingsPanel.tsx` (alerta visual)
- ➕ `src/docs/como-funciona-split-pagamentos.ts`
- ➕ `.lovable/memory/funcionalidades/split-pagamentos-pagarme.md`
- ⏭️ (opcional) `supabase/functions/pagarme-repair-split-transaction/index.ts`

Posso prosseguir com tudo isso? Ou você prefere que eu deixe o item 7 (reparo retroativo) de fora e você trate os R$ 5 manualmente?