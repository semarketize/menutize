

## Corrigir o teste E2E e garantir que ele use chaves sandbox

Dois problemas independentes:

### 1. Bug no envio do `restaurant_id` (causa do erro atual)

A edge function `pagarme-e2e-test` espera `restaurant_id` na **query string**, mas o componente `PaymentsE2ETest.tsx` manda no **body**. Resultado: a função quebra logo no início com "Passe ?restaurant_id=…", e o supabase-js converte isso no genérico **"Edge Function returned a non-2xx status code"** que você está vendo.

**Correção:** ajustar a edge function para aceitar `restaurant_id` tanto do body quanto da query (mais robusto, e mantém o link direto via URL funcionando).

### 2. Risco real: chave de produção em ambiente de teste

Você está certo de se preocupar. Hoje a função usa um único secret `PAGARME_SECRET_KEY` sem checar se é `sk_test_` ou `sk_live_`. Se você cadastrou a chave **live**:
- O teste de cartão falha (cartão `4000000000000010` só existe em sandbox).
- O teste de PIX **gera cobrança real de R$ 50** na sua conta Pagar.me — não é o que queremos num "teste sandbox".

**Correção:** adicionar validação no início da função: se `PAGARME_SECRET_KEY` não começar com `sk_test_`, abortar com mensagem clara orientando a trocar pela chave de teste antes de rodar.

### Mudanças

- **`supabase/functions/pagarme-e2e-test/index.ts`**
  - Aceitar `restaurant_id` do body OU da query (parse condicional do `req.json()` quando `Content-Type: application/json`).
  - Bloquear execução se `PAGARME_SECRET_KEY` não for `sk_test_*`, retornando 400 com mensagem: *"Esta rotina é só para sandbox. Configure `PAGARME_SECRET_KEY` com a chave `sk_test_…` (Dashboard Pagar.me → Configurações → Chaves de API → Sandbox) antes de rodar."*
  - Mesma checagem para `PAGARME_PUBLIC_KEY` (precisa ser `pk_test_*`) — só avisa, não bloqueia, porque o PIX funciona sem ela.

- **`src/pages/admin/PaymentsE2ETest.tsx`**
  - Adicionar um aviso visível acima do botão explicando que o teste exige chaves **sandbox** (`sk_test_` / `pk_test_`) e que rodar com chave **live** geraria cobrança real.

### Como você confirma depois

Depois das correções, ao clicar "Rodar teste sandbox":
- Se as chaves forem `sk_live_…`, aparece a mensagem clara pedindo pra trocar pra sandbox.
- Se forem `sk_test_…`, o relatório completo aparece com PIX + cartão validados.

### Fora de escopo

- Suportar dois pares de chaves simultâneos (test + live separados). Posso adicionar depois se você quiser alternar sem trocar o secret manualmente.

