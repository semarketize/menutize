

# Finalizar pagamento online Pagar.me + onboarding wizard

Hoje a infraestrutura técnica do Pagar.me já está pronta (PIX, cartão, webhook, polling, expiração, validação de CPF), mas a tela do administrador é apenas um painel de leitura que faz upsert sem coletar nenhuma informação real. Faltam: o **wizard de onboarding** para o lojista preencher dados, o **cadastro do recipient + split** na Pagar.me, a **mostra explícita das taxas**, **testes ponta-a-ponta** em sandbox e a substituição do card "Em breve" da aba Pagamento.

## O que será construído

### 1. Wizard de onboarding "Receber online" (4 passos)
Acionado quando o lojista clica em **"Ativar pagamento online"** na aba Pagamento (substitui o card "Em breve"). Componente novo `PaymentOnboardingWizard.tsx` em `src/components/admin/payments/`.

- **Passo 1 — Dados da empresa**: tipo (PF/PJ), CNPJ ou CPF (com máscara), razão social/nome, telefone, email, faturamento mensal estimado, endereço completo (CEP autocomplete via ViaCEP, já existe no projeto).
- **Passo 2 — Documentos KYC**: upload de RG/CNH (PF) ou contrato social (PJ), comprovante de endereço, selfie com documento. Usa o bucket `restaurant-assets` e a compressão de imagem padrão do projeto. Salva em `restaurant_payment_documents`.
- **Passo 3 — Conta para repasse**: banco (lista BR), agência, conta, dígito, tipo (corrente/poupança), CPF/CNPJ titular (deve bater com Passo 1). Mascarado no painel após salvar.
- **Passo 4 — Revisão & taxas**: resumo dos dados + tabela explícita de taxas:
  - Taxa Pagar.me PIX: **0,99%**
  - Taxa Pagar.me cartão à vista: **3,79% + R$ 0,39**
  - Taxa Pagar.me cartão parcelado: conforme tabela
  - Taxa da plataforma Marketize: percentual + fixo configurados (mostra valor de exemplo em R$ 100)
  - Liquidação D+1 cartão / D+0 PIX
  - Checkbox "Li e concordo com taxas e termos"

Estados visuais cobertos: `not_started`, `draft`, `pending_submission`, `in_review`, `pending_documents`, `approved`, `rejected`. Cada estado mostra banner próprio (cor + ação).

### 2. Edge function `pagarme-create-recipient` (nova)
Recebe os dados do wizard e cria o recipient na Pagar.me via `POST /core/v5/recipients` com:
- `register_information` (PF/PJ, doc, endereço, faturamento)
- `default_bank_account` (banco/agência/conta)
- `transfer_settings` (D+1 padrão)

Salva `external_recipient_id`, `external_account_id`, `bank_account_masked`, `legal_name` em `restaurant_payment_recipients`. Atualiza `restaurant_payment_settings.onboarding_status` para `in_review` e `last_submitted_at`.

### 3. Edge function `pagarme-upload-document` (nova)
Faz proxy do upload de documentos KYC para `POST /core/v5/recipients/{id}/kyc_links` ou endpoint equivalente da Pagar.me, salvando `provider_document_id` em `restaurant_payment_documents`.

### 4. Aplicar split nas cobranças (atualização das funções existentes)
Atualizar `pagarme-create-pix-payment` e `pagarme-create-card-token-payment` para:
- Buscar `restaurant_payment_recipients` + `restaurant_payment_settings` do restaurante do pedido.
- Se `payment_online_enabled = true` e `recipient_status = approved`, montar `split` no payload Pagar.me:
  - Recipient do lojista recebe valor total **menos** taxa da plataforma (% + fixo)
  - Recipient master Marketize recebe a taxa da plataforma
- Gravar snapshot do split em `orders.payment_split_snapshot` e em `payment_transactions` (registro completo da transação para auditoria).
- Se não aprovado, bloquear cobrança online no checkout (já está implementado via `isPagarmePaymentApproved`).

### 5. Webhook estendido para recipient
Atualizar `pagarme-webhook` para processar eventos do recipient (`recipient.created`, `recipient.updated`, `recipient.kyc_status_changed`) e refletir em `restaurant_payment_recipients.recipient_status` + `restaurant_payment_settings.onboarding_status` (`approved` / `rejected` / `pending_documents` com `status_reason`).

### 6. Substituir aba Pagamento em `Restaurant.tsx`
- Remover o card "Em breve" das linhas 400-418.
- Substituir pelo `PaymentSettingsPanel` aprimorado com botão **"Ativar pagamento online"** que abre o wizard.
- Card "Tabela de taxas vigentes" sempre visível (mesmo antes de ativar).
- Quando `onboarding_status = approved`: mostra status, conta mascarada, switches por meio (PIX/cartão/parcelas máx), taxa aplicada.
- Toggle "Aceitar pagamento online no checkout" liga/desliga `payment_online_enabled` (já implementado, mantém).

### 7. Testes ponta-a-ponta (sandbox Pagar.me)
Após implementação, executo via `curl_edge_functions`:
- **PIX**: criar pedido teste → invocar `pagarme-create-pix-payment` → conferir QR retornado → simular pagamento via webhook de teste → verificar `payment_status=paid` na ordem.
- **Cartão aprovado**: tokenizar cartão de teste Pagar.me (`4000 0000 0000 0010`) → invocar `pagarme-create-card-token-payment` → conferir aprovação.
- **Cartão recusado**: usar `4000 0000 0000 0002` → conferir mensagem traduzida e `payment_status=failed`.
- **Webhook**: enviar payload simulado com assinatura HMAC válida → conferir update do pedido.
- **Logs**: revisar `edge_function_logs` e `payment_webhooks_log`.

## Arquivos afetados

**Criados:**
- `src/components/admin/payments/PaymentOnboardingWizard.tsx`
- `src/components/admin/payments/Step1CompanyData.tsx`
- `src/components/admin/payments/Step2Documents.tsx`
- `src/components/admin/payments/Step3BankAccount.tsx`
- `src/components/admin/payments/Step4ReviewFees.tsx`
- `src/components/admin/payments/FeesTable.tsx`
- `supabase/functions/pagarme-create-recipient/index.ts`
- `supabase/functions/pagarme-upload-document/index.ts`
- `.lovable/memory/funcionalidades/pagamentos-pagarme.md`

**Modificados:**
- `src/pages/admin/Restaurant.tsx` (aba Pagamento)
- `src/components/admin/PaymentSettingsPanel.tsx` (integra wizard + tabela de taxas)
- `supabase/functions/pagarme-create-pix-payment/index.ts` (split)
- `supabase/functions/pagarme-create-card-token-payment/index.ts` (split + parcelas conforme `card_installments_max`)
- `supabase/functions/pagarme-webhook/index.ts` (eventos de recipient)
- `supabase/config.toml` (registrar `verify_jwt = false` nas duas novas funções públicas? Não — `pagarme-create-recipient` exige JWT do admin)

## Detalhes técnicos

- **Recipient master Marketize**: `PAGARME_MASTER_RECIPIENT_ID` (novo secret) — necessário porque o split precisa de um destino fixo para a taxa da plataforma. **Você precisa criar esse recipient uma única vez no painel da Pagar.me** (passo a passo abaixo) e me passar o ID via `add_secret`.
- **Split**: usa `split[]` no objeto `payments[].credit_card` / `payments[].pix` da Pagar.me v5, com `recipient_id` + `amount` + `type=flat` para o fee fixo da plataforma e `type=percentage` para o lojista (ou inverso — a função calcula em `amount` exato a cada pedido).
- **Validação CPF/CNPJ** server-side em `pagarme-create-recipient` (já temos `isValidCPF`; adiciono `isValidCNPJ`).
- **Storage de documentos**: arquivos vão para `restaurant-assets/{restaurant_id}/payment-docs/{uuid}.{ext}`, RLS já cobre via `can_manage_restaurant_asset`.
- **RLS**: tabelas `restaurant_payment_settings`, `restaurant_payment_recipients`, `restaurant_payment_documents` já têm policies adequadas (admins do próprio restaurante + super_admin).

## Passo a passo manual seu na Pagar.me (uma vez só)

Após eu implementar, você precisa fazer isto **uma única vez**:

1. **Acessar painel Pagar.me** → https://dash.pagar.me → entrar com sua conta master Marketize.
2. **Criar recipient master** (destinatário das taxas da plataforma):
   - Menu **Recebedores → Novo recebedor**
   - Tipo: **PJ Marketize** com seus dados bancários
   - Após criar, copiar o **Recipient ID** (formato `rp_xxxxxxxxxx`)
3. **Me enviar esse ID** → vou pedir via `add_secret` o secret `PAGARME_MASTER_RECIPIENT_ID`.
4. **Ativar webhooks no painel Pagar.me**:
   - Menu **Configurações → Webhooks → Adicionar endpoint**
   - URL: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/pagarme-webhook`
   - Eventos: marcar **todos** de `order.*`, `charge.*`, `recipient.*`, `transaction.*`
   - Copiar o **Signing Secret** gerado e confirmar que bate com o já salvo `PAGARME_WEBHOOK_SECRET` (se for diferente, atualizo).
5. **Confirmar ambiente**: verificar se a `PAGARME_SECRET_KEY` salva é a de **produção** ou **sandbox** (eu peço confirmação antes de testar com cartão real).
6. **Testar com cartões da Pagar.me sandbox** (eu mesmo executo):
   - Aprovado: `4000 0000 0000 0010`
   - Recusado: `4000 0000 0000 0002`
   - PIX: gerar QR e simular via painel sandbox.

Após esses 6 passos manuais + meus testes automáticos, o fluxo fica 100% operacional para você ativar em qualquer restaurante via wizard.

