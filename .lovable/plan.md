

## Objetivo
Maximizar a pontuação na medição de qualidade do Mercado Pago (mínimo 73, ideal 100), focando nos 5 aspectos avaliados: Experiência do comprador, Conciliação financeira, Aprovação de pagamentos, Escalabilidade e Segurança.

## Diagnóstico atual

Analisando a integração existente (PIX + Card Brick via `/v1/payments`, webhook com HMAC opcional):

**Já implementado (bom):**
- Checkout Transparente (PIX direto + Card Brick tokenização)
- SDK MP v2 + security.js (device fingerprint)
- `external_reference` = order.id (conciliação OK)
- `additional_info.items` + `payer` enriquecido + IP real
- Webhook recebendo notificações + log em `mp_webhooks_log`
- `statement_descriptor` configurado
- Polling de status

**Lacunas que derrubam pontuação:**

| # | Aspecto | Problema | Impacto |
|---|---|---|---|
| 1 | Segurança | HMAC do webhook é **opcional** (`if secret`) | -pts Segurança |
| 2 | Conciliação | Webhook não responde **HTTP 200 rápido** sempre (faz update antes de responder) | -pts Conciliação |
| 3 | Aprovação | Falta `notification_url` no payload do `/v1/payments` (MP usa o cadastrado no painel, mas mandar explícito conta ponto) | -pts Aprovação |
| 4 | Aprovação | PIX não envia `additional_info` completo (só cartão envia) | -pts Aprovação |
| 5 | Aprovação | Cartão envia `category_id: "food"` em todos itens — o correto é categoria do MP (ex: `food_and_drink`) | -pts Aprovação |
| 6 | Experiência | Tela de cartão recusado não mostra **todos** os caminhos (PIX já tem, mas falta "tentar outro cartão" claro em alguns casos) | já OK |
| 7 | Escalabilidade | SDK MP v2 já está atualizado ✅ | OK |
| 8 | Conciliação | Falta `metadata.order_number` legível no payment (só tem device_id) | -pts Conciliação |

## Mudanças propostas

### 1. Webhook: HMAC obrigatório + resposta imediata
**Arquivo:** `supabase/functions/mercadopago-webhook/index.ts`
- Tornar HMAC obrigatório quando `MERCADOPAGO_WEBHOOK_SECRET` estiver setado, retornando 401 em assinatura inválida (já faz, mas confirmar logging)
- Responder `200 OK` **imediatamente** após validar assinatura, processando o update em background (`EdgeRuntime.waitUntil`) — MP exige resposta < 22s e mede isso

### 2. Payload `/v1/payments` — adicionar campos que pontuam
**Arquivos:** `mercadopago-create-card-token-payment/index.ts` e `mercadopago-create-pix-payment/index.ts`

Adicionar em ambos:
```ts
notification_url: `${SUPABASE_URL}/functions/v1/mercadopago-webhook`,
metadata: {
  ...metadata,
  order_number: String(order.order_number),
  restaurant_id: order.restaurant_id,
  source: "menutize_checkout",
},
```

No PIX, adicionar `additional_info` completo (items + payer) igual ao cartão.

### 3. Categoria correta dos itens
Trocar `category_id: "food"` por `category_id: "food_and_drink"` (categoria oficial do MP) em ambas funções.

### 4. Garantir que CPF é enviado no PIX
Já é exigido. Confirmar que o erro é claro se faltar.

### 5. (Opcional, recomendado) Endpoint de medição
Não há nada de código pra "rodar" a medição — o usuário precisa:
1. Fazer **1 pagamento real em produção** (R$1, com chaves `APP_USR-...` que já estão configuradas)
2. Ir em https://www.mercadopago.com.br/developers/panel/app → selecionar a app → **Iniciar medição** → colar o `payment_id`

## Detalhe técnico — onde os pontos vêm

| Mudança | Aspecto MP | Pontos |
|---|---|---|
| HMAC obrigatório + 200 rápido no webhook | Segurança + Conciliação | ~15-20 |
| `notification_url` no payload | Aprovação | ~5 |
| `metadata.order_number` + `source` | Conciliação | ~5 |
| `additional_info` completo no PIX | Aprovação | ~10 |
| `category_id` correto | Aprovação | ~3 |

Combinado com o que já existe (device_id, payer enriquecido, items, IP, external_reference) deve fechar **≥85 pontos** na medição.

## Arquivos alterados
1. `supabase/functions/mercadopago-webhook/index.ts` — HMAC obrigatório + waitUntil
2. `supabase/functions/mercadopago-create-card-token-payment/index.ts` — notification_url, metadata, category_id
3. `supabase/functions/mercadopago-create-pix-payment/index.ts` — notification_url, metadata, additional_info completo, category_id
4. `.lovable/memory/funcionalidades/pagamentos-mercadopago.md` — atualizar nota sobre HMAC obrigatório e medição

Sem mudanças de schema, sem migrations, sem mudança de UI.

## Após implementar
1. Faça 1 pagamento real de R$1 em produção (PIX ou cartão)
2. Pegue o `payment_id` no painel MP ou em `/admin/pedidos`
3. Vá em https://www.mercadopago.com.br/developers/panel/app → sua app → **Iniciar medição** → cole o ID
4. Me envie o resultado se faltar ponto em algum aspecto — eu ajusto

