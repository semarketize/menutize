## 🎯 Objetivo

Criar um pacote robusto de **3 novas automações de pagamento** que cobrem todo o ciclo PIX/cartão até a confirmação, com **mensagens em duas partes** (texto + código copiável) e **link de retry** quando o pagamento falha. Tudo seguindo o padrão das automações já existentes (auto-seed, `is_default: true`, mensagem editável mas tipo travado).

---

## 📊 O que já existe hoje (não duplicar)

| Já implementado | Onde |
|---|---|
| `pix_generated` — envia QR code quando PIX é criado | `pagarme-create-pix-payment` chama `buildPixGeneratedMessage` ✅ |
| `pix_paid` — confirma PIX pago e segue para preparo | webhook → `buildPixPaidMessage` ✅ |
| `pix_failed/expired` — avisa com sugestão de retry | webhook → `buildPixFailedMessage` ✅ |
| `card_refused` — cartão recusado com sugestão de PIX | webhook → `buildCardRefusedMessage` ✅ |
| `abandoned_cart` — gatilho existe no AutomationDialog | mas **não há captura de tempo nem disparo automático** |

**Gap identificado:** as mensagens transacionais existem **no nível dos edge functions** (hardcoded), mas:
1. Não aparecem na aba Automações do CRM como "padrão" para o dono ver/editar.
2. Não têm controle de envio das **2 partes separadas** (texto explicativo + código PIX puro para copiar).
3. Não há automação para **recuperação de carrinho abandonado** com link de pagamento real.
4. Não há envio de **lembrete de PIX pendente** entre a geração e a expiração.

---

## 🧩 Plano de implementação

### **Parte 1 — Refatorar PIX gerado em "duas mensagens"**

Hoje `buildPixGeneratedMessage` envia **1 mensagem só** com texto + QR + link. O usuário pediu para separar:
- **Mensagem 1:** explicação amigável ("Recebemos seu pedido, falta confirmar via PIX") + valor + link de acompanhamento.
- **Mensagem 2:** **só o código PIX copia-e-cola puro**, para o cliente conseguir copiar com 1 toque no WhatsApp (sem texto colado junto).

**Arquivos:**
- `supabase/functions/_shared/whatsapp-internal.ts` — separar `buildPixGeneratedMessage` em `buildPixGeneratedIntro` (texto) e manter o código PIX como string crua.
- `supabase/functions/pagarme-create-pix-payment/index.ts` e `mercadopago-create-pix-payment/index.ts` — chamar `sendWhatsAppInternal` 2x sequencialmente (com pequeno delay de 500ms), cada uma com idempotency_key separado: `pix_generated_intro:<order_id>` e `pix_generated_code:<order_id>`.

### **Parte 2 — Nova automação: `pix_pending_reminder`**

**Trigger:** PIX criado há **N minutos** (default 5 min), `payment_status='awaiting_payment'`, ainda não pago e não expirado.
**Mensagem padrão:** lembrete amigável ("Vimos que seu PIX está aguardando, segue o código de novo") + reenvio do código copia-e-cola.

**Implementação:**
- Nova edge function `pagarme-pending-pix-reminder-cron` (rodando a cada 5 min via `pg_cron`).
- Query: `orders` com `payment_status='awaiting_payment'`, `payment_expires_at > now()`, `created_at < now() - 5min`, e `payment_qr_code IS NOT NULL`.
- Para cada pedido elegível, ler `campaign_automations` do restaurante com `trigger_type='pix_pending_reminder'` e `is_active=true`. Se existir e nunca foi enviado para esse pedido (idempotency `pix_reminder:<order_id>`), envia 2 mensagens (texto + código).

### **Parte 3 — Nova automação: `payment_link_recovery` (carrinho abandonado com link de pagamento)**

Hoje o `abandoned_carts` salva os itens mas **não cria pedido nem link de pagamento** — só envia uma mensagem genérica via `wa.me`. O usuário quer **link real onde o cliente clica e paga direto**.

**Estratégia:**
- Quando o carrinho fica abandonado por **N minutos** (default 30), o cron cria um **rascunho de pedido** (status `pending`, `payment_status='awaiting_payment'`) com os itens salvos e gera **link de checkout retomado** apontando para `/menu/<slug>/checkout?cart_id=<abandoned_cart_id>`.
- A página `Checkout.tsx` já tem lógica de dedupe — só precisa aceitar `?cart_id=xxx` para pré-preencher itens/telefone.
- Envia **1 mensagem** com link único: *"Vimos que faltou só finalizar! Termine seu pedido aqui: [link]"*.

**Arquivos:**
- Nova edge function `cart-recovery-cron` (a cada 10 min).
- `src/pages/Checkout.tsx` — aceitar `?cart_id=` para pré-preencher (consulta `abandoned_carts` por id, popula carrinho).
- Nova função do hook `evaluateAutomation` para `payment_link_recovery` (mostrar elegíveis no painel).

### **Parte 4 — Auto-seed das 3 novas automações como padrão**

Em `src/hooks/useCRM.ts`, expandir o seed para incluir:

| Tipo | Nome | Config | Mensagem padrão |
|---|---|---|---|
| `pix_pending_reminder` | "Lembrete de PIX pendente" | `{ minutes: 5, is_default: true }` | "Oi {nome}, vimos que seu PIX do pedido #{numero_pedido} ainda está aguardando. Segue o código abaixo 👇" |
| `payment_link_recovery` | "Recuperação de carrinho com link" | `{ minutes: 30, is_default: true }` | "Oi {nome}, faltou só pagar! Continue seu pedido na {nome_restaurante}: {link_pagamento}" |
| `payment_failed_recovery` | "Pagamento recusado — recuperação" | `{ is_default: true }` | (já existe via `buildCardRefusedMessage`, mas vai aparecer no painel para o dono ver/editar) |

Total de **automações padrão da plataforma**: passa de **5 → 8**.

### **Parte 5 — Variável nova `{link_pagamento}`**

Adicionar em `replaceVariables` (useCRM.ts) e nas variáveis disponíveis no `AutomationDialog.tsx`. Resolve para:
- `https://<dominio>/menu/<slug>/checkout?cart_id=<id>` (carrinho abandonado)
- `https://<dominio>/menu/<slug>/pedido/<order_id>/pagar` (pedido com PIX pendente — usa página de tracking que já tem o QR exposto)

### **Parte 6 — Configuração do cron (pg_cron + pg_net)**

Migration que agenda 2 jobs:
- `pix-pending-reminder-cron`: `*/5 * * * *`
- `cart-recovery-cron`: `*/10 * * * *`

Ambos chamando os edge functions correspondentes via `net.http_post` com `service_role` no header (pois rodam server-side).

### **Parte 7 — UI: badges e cores das novas automações**

Em `AutomationsTab.tsx` adicionar:
- `pix_pending_reminder` → badge "PIX Pendente" (laranja/amber)
- `payment_link_recovery` → badge "Link de Pagamento" (azul/blue)
- `payment_failed_recovery` → badge "Recuperação" (vermelho suave)

E em `triggerTypes` no `AutomationDialog.tsx` adicionar as opções com config inputs apropriados (minutos).

---

## 🛡️ Garantias de qualidade

- **Idempotência total**: cada mensagem usa `idempotency_key` específico, garantindo que o cron pode rodar várias vezes sem duplicar envios.
- **Respeita fila antibanimento**: tudo passa por `sendWhatsAppInternal` que respeita os limites globais (já restritos a super_admin).
- **Pagamento concluído cancela tudo**: ao detectar `payment_status='paid'` no webhook, marca o pedido com flag interna que impede reenvios pendentes.
- **Padrão = não desativável**: as 3 novas automações seguem a mesma regra das outras 5 (switch travado, mensagem editável).
- **Mensagem em 2 partes**: PIX intro + código separado, com delay de 500ms entre envios para chegar em ordem no WhatsApp.

---

## 📋 Ordem de execução

1. ✅ Refatorar `whatsapp-internal.ts` (split do PIX em intro + código)
2. ✅ Atualizar `pagarme-create-pix-payment` e `mercadopago-create-pix-payment` para enviar 2 mensagens
3. ✅ Criar edge function `pix-pending-reminder-cron`
4. ✅ Criar edge function `cart-recovery-cron`
5. ✅ Atualizar `Checkout.tsx` para aceitar `?cart_id=`
6. ✅ Migration: agendar 2 cron jobs com `pg_cron`
7. ✅ Expandir `useCRM.ts` com 3 novas automações no auto-seed + lógica de `evaluateAutomation`
8. ✅ Atualizar `AutomationDialog.tsx` (triggerTypes, defaultTemplates, configs, variável `{link_pagamento}`)
9. ✅ Atualizar `AutomationsTab.tsx` (labels e cores)
10. ✅ Atualizar memória `mem://funcionalidades/crm-clientes.md` com as 8 automações padrão

---

## ❓ O que **não** vou fazer (a confirmar)

- Não vou expor edição dos **textos hardcoded em edge functions** (ex: `buildPixPaidMessage`) — eles continuam no servidor para garantir consistência. Os templates editáveis ficam **só no nível das automações do CRM**, que já cobrem todos os disparos relevantes.
- Não vou criar tabela nova: aproveito `abandoned_carts` + `orders` + `campaign_automations` que já existem.
- Não vou implementar **WhatsApp Cloud API oficial** (existe roadmap em `src/docs/automacoes-whatsapp-api.ts` mas é trabalho fora de escopo) — continuamos no Z-API.

Posso seguir com tudo, ou quer ajustar algo (ex: tempos default de cron, número de tentativas de reenvio, etc.)?