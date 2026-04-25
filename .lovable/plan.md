## Objetivo

Deixar transparente para o restaurante as **3 etapas reais** da ativação do pagamento online, evitando expectativa errada e conflito quando os saques ainda estão bloqueados:

1. **Solicitação enviada** → equipe Marketize cria manualmente na Pagar.me (~1 dia útil)
2. **Conta vinculada mas em afiliação** → Pagar.me valida (até 72h). Pode receber pagamentos, **não pode sacar**
3. **Status "active"** → tudo liberado

Hoje só temos os estados 1 e 3 visíveis; o estado 2 (afiliação) some da UI e o cliente não entende por que o saque está bloqueado.

---

## Mudanças

### 1. `src/components/admin/payments/ActivationPendingCard.tsx`
- Adicionar **2 novas variantes**: `linked_in_affiliation` e `linked_active`.
- Refinar texto do `pending`: deixar claro que **depois** do 1 dia útil ainda há até 72h da Pagar.me.
- `linked_in_affiliation`: tom amarelo, ícone Clock, "Conta criada — em validação final na Pagar.me. Você já pode aceitar PIX e cartão. Saques ficam liberados quando o status mudar para Ativo (até 72h)." Mostrar "vinculado há X horas".
- `linked_active`: tom verde com botão **"OK, entendi"** que dispensa o card via `localStorage` (`payment-activation-ack-${restaurantId}`) — não reaparece após dispensado.

### 2. `src/components/admin/PaymentSettingsPanel.tsx`
- Combinar `activation.status` + `useRecipientStatus()`:
  - `activation.status === 'pending' | 'in_creation'` → renderizar card existente.
  - `activation.status === 'linked' && recipientStatus !== 'active'` → renderizar variante nova `linked_in_affiliation`.
  - `recipientStatus === 'active'` → renderizar `linked_active` (se ainda não dispensado).
  - `rejected` → mantém comportamento atual.
- No bloco de toggles PIX/Cartão: adicionar tooltip explicativo quando `canTransact = true` mas `canWithdraw = false`: "Pagamentos online já funcionam. Saques liberam quando a Pagar.me confirmar (até 72h)."

### 3. `src/components/admin/financeiro/RecipientStatusCard.tsx`
- Banner amarelo persistente quando `recipientStatus ∈ ('affiliation','registration')`: "Sua conta está em validação final na Pagar.me (até 72h). Você pode receber pagamentos, mas saques ficam liberados quando o status mudar para 'Ativo' aqui."
- Mostrar tempo desde `last_synced_at` ("verificado há X minutos") + botão de re-sincronizar (já existente, manter).

### 4. `src/components/admin/financeiro/WithdrawDialog.tsx`
- Quando `canWithdraw = false` (status ainda não é `active`), substituir o botão "Solicitar saque" por uma mensagem inline: "🔒 Saques disponíveis após a Pagar.me ativar sua conta (até 72h da vinculação). Status atual: `affiliation`." + link "Atualizar status" que dispara `pagarme-sync-recipient`.

### 5. `src/pages/superadmin/SuperPaymentActivations.tsx`
- Adicionar **5ª aba** "Em afiliação" entre "Vinculados" e "Rejeitados".
- Query lista solicitações `status='linked'` cujo `restaurant_payment_recipients.recipient_status` está em `('affiliation','registration','under_review')`.
- Para cada item: botão "Sincronizar agora" que invoca `pagarme-sync-recipient` e atualiza a query.
- Mostrar badge com tempo desde a vinculação ("vinculado há 14h").

### 6. `src/components/superadmin/ManualLinkRecipientDialog.tsx`
- Após `pagarme-link-recipient` retornar com sucesso, mostrar toast diferenciado:
  - Se `provider_status === 'active'` → toast verde "Vinculado e 100% liberado".
  - Se `provider_status` ∈ `('affiliation','registration')` → toast amarelo "Vinculado — em afiliação na Pagar.me. Cliente verá aviso de até 72h. A reconciliação automática vai detectar quando virar 'active'."

### 7. **Não** vamos fazer agora (acordado)
- Notificação automática (admin_notifications) quando virar `active` — só o aviso visual é suficiente.
- Edição do `pagarme-reconcile/index.ts` para gerar notification.

---

## Arquivos editados

- `src/components/admin/payments/ActivationPendingCard.tsx` (refinar + 2 estados)
- `src/components/admin/PaymentSettingsPanel.tsx` (lógica de variante + tooltip)
- `src/components/admin/financeiro/RecipientStatusCard.tsx` (banner persistente)
- `src/components/admin/financeiro/WithdrawDialog.tsx` (bloqueio claro de saque)
- `src/pages/superadmin/SuperPaymentActivations.tsx` (aba "Em afiliação")
- `src/components/superadmin/ManualLinkRecipientDialog.tsx` (toast diferenciado)

Sem mudanças de schema. Sem novas edge functions. Reutilizamos toda a infra já existente (`useRecipientStatus`, `pagarme-sync-recipient`, `restaurant_payment_recipients.recipient_status`).