## Objetivo
Corrigir o pagamento online por cartão para enviar o endereço de cobrança completo e os dados complementares que o gateway espera, evitando falhas de validação como `billing | "street" is required` e reduzindo recusas por payload incompleto.

## Diagnóstico confirmado
- A falha atual não é uma recusa da operadora; é erro de validação do gateway antes da autorização.
- A captura enviada mostra `validation_error | billing | "street" is required`.
- A edge function `supabase/functions/pagarme-create-card-token-payment/index.ts` hoje envia `billing_address` no formato v5 (`line_1`, `zip_code`, etc.), mas está montando `line_1` sem seguir exatamente a formatação pedida e sem enviar um objeto `customer.billing`/`address` alternativo.
- O checkout salva no pedido apenas `delivery_cep`, `delivery_street`, `delivery_number`, `delivery_complement`, `delivery_neighborhood` e `delivery_address`. Não existe hoje `delivery_city` nem `delivery_state` persistidos no pedido.
- O cadastro do restaurante hoje só tem `restaurants.address` em texto livre; não há colunas separadas confiáveis para cidade/UF/CEP do estabelecimento.

## Implementação proposta
### 1) Refatorar a edge function de cartão
Arquivo: `supabase/functions/pagarme-create-card-token-payment/index.ts`

- Substituir a montagem atual de billing por uma rotina mais completa, com validação explícita:
  - `street`
  - `number`
  - `neighborhood`
  - `zip_code`
  - `city`
  - `state`
  - `country`
- Montar dois formatos de endereço no payload:
  - `payments[0].credit_card.card.billing_address` com `line_1`, `line_2`, `zip_code`, `city`, `state`, `country`
  - `customer.billing` ou `customer.address` com campos explícitos equivalentes quando necessário como fallback compatível
- Ajustar `line_1` para o formato documentado pelo gateway:
  - `Número, Rua, Bairro`
  - Ex.: `123, Rua das Flores, Centro`
- Adicionar validação server-side antes da chamada externa:
  - se faltar algum campo obrigatório para delivery, retornar erro claro como `Endereço de cobrança incompleto: rua, número, bairro, cidade, estado ou CEP ausente`.
- Remover o fallback genérico silencioso para pedidos delivery incompletos. Para delivery, se o endereço estiver incompleto, a função deve falhar com mensagem clara em vez de inventar cidade/UF.
- Para pickup/dine_in:
  - usar endereço do restaurante apenas se houver dados confiáveis o bastante
  - caso não haja estrutura suficiente no banco, manter fallback temporário controlado, mas com log explícito de que billing real não estava disponível
- Incluir dados adicionais úteis no payload do pedido, quando disponíveis:
  - `shipping` para pedidos delivery
  - `ip` do cliente a partir de headers (`x-forwarded-for`, `cf-connecting-ip`)
  - opcionalmente `device`/`session_id` se o frontend passar esses dados
  - `customer.name`, `document`, `phones`, `email` já continuam
- Melhorar logs estruturados:
  - resumo do billing montado
  - se usou endereço do pedido, do restaurante, ou fallback
  - JSON completo de erro retornado pelo gateway
  - status/charge/transaction quando houver resposta parcialmente criada

### 2) Persistir cidade e estado do endereço no pedido
Arquivos:
- migração nova em `supabase/migrations/`
- `src/pages/Checkout.tsx`

- Criar colunas no pedido para armazenar:
  - `delivery_city text`
  - `delivery_state text`
- No checkout:
  - preencher cidade e UF automaticamente junto com ViaCEP
  - salvar `delivery_city` e `delivery_state` no `orderData`
  - restaurar esses campos quando houver autofill por telefone
- Isso elimina a necessidade de a edge function inventar `city: "Cidade"` e `state: "SP"` para pedidos delivery.

### 3) Tornar o formulário de checkout coerente com o pagamento online
Arquivo: `src/pages/Checkout.tsx`

- Endurecer a validação para cartão online em delivery:
  - CEP obrigatório
  - rua obrigatória
  - número obrigatório
  - bairro obrigatório
  - cidade obrigatória
  - UF obrigatória
- Para pickup com cartão online:
  - não exigir endereço do cliente, mas sinalizar que o sistema usará endereço do estabelecimento
- Adicionar mensagens mais claras ao usuário quando o endereço necessário ao billing estiver incompleto.

### 4) Melhorar a UX de erro no cartão
Arquivo: `src/pages/CardPayment.tsx`

- Mapear especificamente erros do gateway relacionados a billing/endereço:
  - `billing.street`
  - `billing.zip_code`
  - `billing.city`
  - `billing.state`
  - `validation_error`
- Exibir mensagens orientadas à ação, por exemplo:
  - `Endereço incompleto. Revise CEP, rua, número, bairro, cidade e estado.`
- Diferenciar claramente:
  - erro de validação do payload
  - pagamento recusado pela operadora
  - análise de risco

### 5) Validar o fluxo com teste ponta a ponta
Arquivos:
- `supabase/functions/pagarme-e2e-test/index.ts`
- possivelmente `src/pages/superadmin/SuperPaymentsE2ETest.tsx`

- Atualizar o teste E2E para criar pedido de cartão com endereço completo realista:
  - `delivery_cep`
  - `delivery_street`
  - `delivery_number`
  - `delivery_neighborhood`
  - `delivery_city`
  - `delivery_state`
- Registrar no relatório do teste:
  - payload billing gerado
  - resposta do gateway
  - status persistido na order e em `payment_transactions`

## Detalhes técnicos
```text
Frontend Checkout
  -> salva pedido com endereço completo (incluindo cidade/UF)
  -> CardPayment tokeniza cartão
  -> edge function monta payload robusto
  -> gateway valida billing + antifraude
  -> order/payment_transactions atualizados
```

Campos de billing recomendados no backend:
```text
street
number
neighborhood
zip_code
city
state
country=BR
line_1 = "{number}, {street}, {neighborhood}"
line_2 = complement
```

Dados adicionais recomendados para reduzir problemas futuros:
```text
shipping (delivery)
ip (headers da request)
device/session_id (se decidirmos coletar no frontend)
```

## Resultado esperado
- O cartão deixa de falhar por endereço incompleto/malformado.
- O backend passa a rejeitar de forma clara pedidos com billing inválido antes de chamar o gateway.
- O checkout passa a salvar todos os dados necessários para cobrança.
- Fica mais fácil distinguir erro nosso de recusa/análise do gateway.
- O fluxo de cartão fica alinhado com o nível de robustez que o PIX já tem hoje.