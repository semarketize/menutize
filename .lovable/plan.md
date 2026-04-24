## 🔍 Diagnóstico do problema atual

Investiguei a base e identifiquei **3 causas combinadas** para o R$5 sumido e o saldo zerado:

### 1. Recebedor está em `affiliation`, não `active`
Conforme a doc da Pagar.me que você mandou, `affiliation` significa **"pode transacionar mas NÃO pode sacar"** — fica até **72h** aguardando aprovação. Nosso código (`pagarme-link-recipient`) está erradamente classificando `affiliation` como `active` no banco, então a UI promete saque que a Pagar.me não vai liberar.

### 2. Webhook não tem assinatura → todos os eventos são rejeitados
Os 20 últimos eventos (`charge.paid`, `order.paid`, etc.) chegam com `signature_valid=false` ("missing signature header") e ficam `processed=false`. Por isso o `payment_transactions.paid_at` do pedido #46 não está propagado e o saldo não atualiza.

### 3. Sem sincronização do recipient + sem handlers de eventos `recipient.*` / `transfer.*`
Mesmo que o webhook funcionasse, não há código tratando mudanças de status do recebedor nem dos saques.

---

## 📋 Plano de implementação

### **Fase 1 — Transparência do status do recebedor**

**Backend:**
- Nova edge function `pagarme-sync-recipient` (POST `{restaurant_id}`): chama `GET /recipients/:id` da Pagar.me, normaliza o status real (`registration` / `affiliation` / `active` / `refused` / `suspended` / `blocked` / `inactive`) e atualiza `restaurant_payment_recipients` (incluindo `recipient_metadata.pagarme_status` e `recipient_metadata.status_history[]`).
- Nova edge function `pagarme-sync-all-recipients` (cron a cada 6h via pg_cron): sincroniza todos os recebedores em estados intermediários e detecta a transição para `active`.
- Corrigir `pagarme-link-recipient/index.ts` linha 123: `affiliation` e `registration` viram `recipient_status='in_review'`, **não `active`**.
- Mesma correção em `pagarme-create-recipient/index.ts`.
- Migration para garantir os valores do enum `recipient_status` (adicionar `affiliation`, `registration`, `suspended`, `blocked`, `inactive` se faltarem).

**Frontend:**
- Novo `RecipientStatusCard.tsx` no topo da aba "Saldo" com banner colorido por status:
  - 🟡 **Em análise (até 72h)** — affiliation: explica que pagamentos funcionam mas saques esperam aprovação
  - 🟡 **Pré-credenciamento** — registration: aguardando auto-credenciamento
  - 🟢 **Conta ativa** — active: tudo liberado
  - 🔴 **Recusada / Suspensa / Bloqueada / Inativa** — com motivo + CTA "Falar com suporte"
- Botão "Atualizar status" → chama `pagarme-sync-recipient` + invalida queries de balance
- Mostra transfer_schedule, conta bancária mascarada, última verificação
- Hook novo `useRecipientStatus.ts` para consumir
- `BalanceCard` e `DashboardBalanceWidget`: desabilitam botão de saque com tooltip explicando o motivo real (não só "noRecipient")
- Quando cron detectar approval (`affiliation→active`): toast realtime + badge no menu lateral "Conta aprovada 🎉"

---

### **Fase 2 — Corrigir o webhook (causa raiz do saldo)**

- Adicionar variável de ambiente `PAGARME_WEBHOOK_ALLOW_UNSIGNED` (default `false`). Quando `true`, o webhook processa eventos sem assinatura mas marca `signature_valid=false` para auditoria. Em produção, deixar `false` após o secret estar bem configurado.
- Logar headers recebidos quando assinatura falhar, para diagnosticar config do painel Pagar.me.
- Adicionar handlers em `pagarme-webhook/index.ts`:
  - `recipient.status_changed` / `recipient.updated` → atualiza `restaurant_payment_recipients` + `restaurant_payment_settings.onboarding_status` quando virar active
  - `transfer.created` / `transfer.processing` / `transfer.paid` / `transfer.failed` / `withdraw.*` → atualiza `pagarme_withdrawals` com `external_withdrawal_id`
- Nova edge function `pagarme-replay-webhooks` (super_admin only): reprocessa eventos `processed=false` dos últimos 7 dias após corrigir o secret.

---

### **Fase 3 — Componente educativo "Como funciona seu dinheiro"**

- Novo `PaymentFlowExplainer.tsx` em **acordeão colapsado por padrão** dentro da aba "Saldo":
  - Timeline visual: Cliente paga → Pagar.me processa split → Aguardando liberação (PIX D+1 / Cartão D+30) → Disponível para saque → TED até a conta (D+1 útil, R$3,67)
  - FAQ: "Por que meu R$ ainda não está disponível?", "O que é affiliation?", "Quando recebo cartão?", "Por que ainda não posso sacar?"
- `TransactionDetailDrawer`: adicionar "Data prevista de liberação" calculada de `paid_at + (PIX:1d / Cartão:30d)`.

---

### **Fase 4 — Sincronização cruzada após approval**

- Quando `recipient.status_changed → active` (via webhook OU cron):
  - Atualiza `restaurant_payment_settings.onboarding_status='approved'`, `approved_at=now()`
  - Dispara backfill: chama `pagarme-balance` + `pagarme-list-withdrawals`
  - Cria notificação in-app (toast realtime via Supabase channel + badge no AdminSidebar até ser lida)

---

### 📁 Arquivos

**Novos (8):**
- `supabase/functions/pagarme-sync-recipient/index.ts`
- `supabase/functions/pagarme-sync-all-recipients/index.ts`
- `supabase/functions/pagarme-replay-webhooks/index.ts`
- `src/components/admin/financeiro/RecipientStatusCard.tsx`
- `src/components/admin/financeiro/PaymentFlowExplainer.tsx`
- `src/hooks/useRecipientStatus.ts`
- Migration: enum `recipient_status` completo + cron schedule (via insert tool, não migration)

**Modificados (8):**
- `supabase/functions/pagarme-webhook/index.ts` — handlers `recipient.*` / `transfer.*`, modo unsigned controlado, log headers
- `supabase/functions/pagarme-link-recipient/index.ts` — não promover affiliation/registration a active
- `supabase/functions/pagarme-create-recipient/index.ts` — idem
- `src/components/admin/financeiro/BalanceCard.tsx` — desabilitar saque por status real
- `src/components/admin/DashboardBalanceWidget.tsx` — refletir status
- `src/pages/admin/Financeiro.tsx` — incorporar RecipientStatusCard + PaymentFlowExplainer + listener realtime
- `src/hooks/usePagarmeBalance.ts` — incluir recipient_status no retorno
- `src/components/AdminSidebar.tsx` — badge de approval pendente

---

### ⚙️ Decisões confirmadas pelo usuário

- ✅ **Assinatura webhook**: modo dev/prod via `PAGARME_WEBHOOK_ALLOW_UNSIGNED`
- ✅ **Sync recipient**: manual + cron 6h para contas em análise
- ✅ **Notificação aprovação**: toast + badge in-app no admin
- ✅ **Explicador**: acordeão colapsado por padrão na aba Saldo

---

### 🎯 Resultado esperado

1. Cliente abre `/admin/financeiro` e vê **claramente**: "Sua conta está em análise pela Pagar.me. Em até 72h ela será aprovada e você poderá sacar. Os R$X recebidos estão guardados em 'A receber' e aparecerão no saldo disponível assim que a aprovação sair."
2. Quando a Pagar.me aprovar, o sistema detecta sozinho (cron 6h ou webhook) e notifica o restaurante.
3. O R$5 do pedido #46 vai aparecer corretamente em "A receber" assim que o webhook processar (ou após próximo polling) e migrará para "Disponível" quando: (a) recipient virar `active` E (b) prazo PIX D+1 expirar.
4. Auditoria total: histórico de status do recebedor armazenado, eventos reprocessáveis, transparência sobre por que cada centavo está onde está.