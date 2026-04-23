## Onboarding híbrido: formulário do cliente + ativação manual pelo super admin

Sua intuição está certa. Hoje o wizard tenta criar a conta direto na Pagar.me a partir do que o cliente preencheu, e qualquer divergência com o que a Pagar.me exige no formulário oficial (o do print que você mandou) faz a aprovação cair. Vou refatorar o fluxo para o caminho mais estável: **o restaurante preenche um formulário com exatamente os mesmos campos que a Pagar.me pede, isso vira uma "solicitação" pendente para você (super admin) revisar, criar manualmente na Stone/Pagar.me, e depois colar o** `rp_…` **para vincular. Essas solicitações devem chegar em uma aba/tela específica do painel do super admin.**

A criação automática continua existindo como opção avançada (já temos `LinkExistingRecipient`), mas deixa de ser o caminho padrão recomendado.

### Fluxo novo (lado do restaurante)

1. Em **Configurações → Pagamento online**, ao clicar **"Ativar pagamento online"**, o cliente vê duas opções:
  - **Solicitar ativação (recomendado)** — preenche formulário, equipe aprova em até 1 dia útil. *Padrão.*
  - Já tenho conta Pagar.me — vincula via `rp_…` (existente) e caso não saiba como nem onde encontrar essa chave, ele pode chamar o suporte para ajudar ele.
2. Ao escolher solicitar ativação, abre um wizard novo de 4 passos com **os campos idênticos ao formulário oficial de "Criar recebedor" da Pagar.me** (o do seu print): tipo de pessoa, dados cadastrais, endereço, sócios (PJ), faturamento, conta bancária, anexos. Todo campo obrigatório lá vira obrigatório aqui.
3. Ao enviar, gravamos em uma nova tabela `payment_activation_requests` com `status = pending`, snapshot completo dos dados e referência para os arquivos já enviados em `restaurant_payment_documents`.
4. O `restaurant_payment_settings.onboarding_status` vai para `awaiting_manual_review`. O restaurante vê um card: *"Recebemos seus dados. Equipe Marketize está validando — você será avisado em até 1 dia útil." E essa mensagem permanece até que seja de fato ativado através do painel do super admin através da informação da chave.*

### Fluxo novo (lado do super admin)

Nova página `**/superadmin/payment-activations**` (`SuperPaymentActivations.tsx`), só para super admin:

1. **Lista de solicitações** com filtro por status (`pending | awaiting_recipient_id | active | rejected`).
2. **Detalhe da solicitação** mostra:
  - Todos os campos preenchidos pelo cliente, prontos para você copiar/colar no painel da Pagar.me.
  - Lista de documentos com link de visualização (URLs assinadas curtas via storage).
  - Botão **"Copiar JSON resumo"** (formato pronto para colar).
3. Ações disponíveis:
  - **Marcar como em criação** — você vai criar manualmente na Pagar.me agora.
  - **Vincular Recipient ID** — após criar lá, cole o `rp_…`. Internamente chama a edge function `pagarme-link-recipient` que já existe (validamos que o recipient pertence à master account, persistimos em `restaurant_payment_recipients`, marcamos `onboarding_status = approved` quando a Pagar.me retornar `active`).
  - **Rejeitar com motivo** — devolve para o cliente com mensagem explicando o que precisa corrigir.

### Banco

Migration nova:

- Tabela `payment_activation_requests`:
  - `id`, `restaurant_id` (fk lógica), `requested_by` (uid), `status` (enum: `pending | in_creation | linked | rejected`), `payload` (jsonb com todos os campos do formulário), `documents` (jsonb com refs), `notes_admin` (texto), `rejection_reason`, `linked_recipient_id`, `created_at`, `updated_at`, `reviewed_at`, `reviewed_by`.
  - RLS: admin do próprio restaurante lê/insere o seu; super admin lê/atualiza tudo.
- Adicionar valor `awaiting_manual_review` ao enum `payment_onboarding_status` (se já não cobrir esse caso) — verifico antes de migrar.

### Frontend — arquivos novos/alterados

- **Novo:** `src/pages/superadmin/SuperPaymentActivations.tsx` (lista + detalhe).
- **Novo:** `src/components/admin/payments/RequestActivationWizard.tsx` (4 passos espelhando o form oficial; reaproveita `Step2Documents` para anexos e `Step3BankAccount` para conta).
- **Novo:** `src/components/admin/payments/ActivationPendingCard.tsx` (status amigável quando há solicitação aberta).
- **Alterado:** `src/components/admin/payments/PaymentOnboardingWizard.tsx` — tela inicial de escolha vira 3 opções, com a manual como **padrão recomendada**.
- **Alterado:** `src/components/SuperAdminSidebar.tsx` — novo item "Ativações de pagamento" (ícone `BadgeCheck`).
- **Alterado:** `src/App.tsx` — registrar rota `/superadmin/payment-activations`.

### Campos obrigatórios revisados (espelhar a Pagar.me)

Comparado ao print/form oficial, vou ajustar o wizard para incluir o que hoje está faltando ou está com valor "chumbado" (que é o que mais quebra aprovação):

- **Sócio responsável (PJ)**: nome completo, CPF, data de nascimento real, nome da mãe, e-mail e telefone separados do contato da empresa, endereço residencial separado do endereço da empresa, ocupação profissional. *(Hoje copiamos a razão social como nome do sócio e usamos `1990-01-01` como nascimento — isso reprova.)*
- **Empresa (PJ)**: data de fundação real, faturamento anual real, tipo societário (LTDA/EIRELI/MEI/SA), nome fantasia obrigatório.
- **Endereço**: ponto de referência opcional (não mandar "N/A").
- **Conta bancária**: tipo de conta (corrente/poupança), titular obrigatoriamente igual ao CNPJ/CPF principal — já existe, manter validação.
- **Anexos** (já temos): identidade frente/verso, selfie, comprovante de endereço, contrato social (PJ). Adicionar comprovante de faturamento opcional.

### Limpeza no caminho automático

O fluxo automático fica disponível mas com um aviso claro: *"Caminho avançado — sujeito a recusa por validação. Em caso de erro, use a solicitação manual."* Mantém retrocompatibilidade para quem já estava no meio do processo.

### Fora de escopo

- Webhook automático da Pagar.me notificando aprovação do recipient criado manualmente — você marca como `linked` ao colar o `rp_…`. Posso adicionar polling de status depois.
- E-mail/WhatsApp automático ao restaurante quando você aprova/rejeita — fica como próximo passo se você quiser.

### Resultado prático

- Cliente preenche um único formulário fiel ao oficial → você recebe na fila → cria na Pagar.me com confiança → cola o `rp_…` → conta dele fica ativa. Sem mais "deu erro na criação" misterioso.
- A página de teste E2E e a rotina automática continuam existindo para quando você quiser usar.