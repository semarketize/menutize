

## Diagnóstico
Erro 400 do MP: `The name of the following parameters is wrong: [additional_info.payer.address.neighborhood, additional_info.shipments.receiver_address.neighborhood]`.

Em `supabase/functions/mercadopago-create-card-token-payment/index.ts` (linhas 186-246), o objeto `address` é construído com a chave `neighborhood`, e depois reusado em **3 lugares**:
1. `payerObj.address` (linha 205)
2. `additionalInfo.payer.address` (linha 232)
3. `additionalInfo.shipments.receiver_address` (linha 239, via spread)

A API `/v1/payments` do Mercado Pago não aceita `neighborhood` em nenhum campo de endereço. Os campos válidos são: `zip_code`, `street_name`, `street_number` (e em `receiver_address`: `apartment`, `city_name`, `state_name`, `floor`).

## Correção

Remover a chave `neighborhood` do objeto `address`. Não há substituto direto — o MP simplesmente não armazena bairro no payment. Isso não reduz o anti-fraude porque CEP + rua + número já identificam a localização.

**Único arquivo alterado:** `supabase/functions/mercadopago-create-card-token-payment/index.ts`

Mudança:
```ts
// linhas 186-191 — remover linha 190
const address = (order.delivery_cep || order.delivery_street) ? {
  zip_code: onlyDigits(order.delivery_cep || ""),
  street_name: order.delivery_street || "",
  street_number: order.delivery_number ? Number(...) || order.delivery_number : "",
  // neighborhood removido
} : undefined;
```

O resto do payload (device_id, payer enriquecido, items, IP) continua igual — só o campo inválido sai.

## Impacto
- Pagamento volta a ser aceito pelo MP (sem o 400).
- Anti-fraude continua robusto: device_id + items + payer + IP + CEP/rua/número permanecem.
- Sem migrations, sem mudanças de schema, sem alteração de UI.

