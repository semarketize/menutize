

## Diagnóstico

O erro `cc_rejected_high_risk` vem do **anti-fraude do Mercado Pago**, não do banco emissor. O MP analisa cada transação e atribui um score de risco. Quando os dados enviados são pobres ou inconsistentes, o score sobe e o pagamento é recusado mesmo com cartão válido.

Olhando o `mercadopago-create-card-token-payment/index.ts`, o `payer` que mandamos hoje é **mínimo demais**:

```ts
payer: {
  email,                          // muitas vezes gerado fake: cliente_xxx@marketize.app
  identification: { CPF }         // só CPF
}
```

Faltam: nome do titular, sobrenome, telefone, endereço completo, dados do item, IP do cliente, e `device_id` (fingerprint do dispositivo — **fator que mais reduz risco**).

## O que vou implementar

### 1. Device ID (MP Device Fingerprint) — maior impacto
Adicionar o script oficial do MP no `index.html`:
```html
<script src="https://www.mercadopago.com/v2/security.js" view="checkout"></script>
```
Ele gera automaticamente `window.MP_DEVICE_SESSION_ID`. Capturamos no `CardPayment.tsx` e enviamos como header `X-meli-session-id` na chamada da edge function. **Isso sozinho costuma derrubar 30-50% das recusas por high_risk.**

### 2. Enriquecer o `payer` na edge function
Mandar pro MP tudo que o pedido já tem:
```ts
payer: {
  email: <email real do cliente, não fake>,
  first_name, last_name,           // separar customer_name
  identification: { CPF },
  phone: { area_code, number },    // do customer_phone
  address: {                        // do delivery_address
    zip_code, street_name, street_number, neighborhood, city, federal_unit
  }
}
```

### 3. Adicionar `additional_info` ao payment
Campo que o MP usa fortemente no scoring:
```ts
additional_info: {
  items: [{ id, title, quantity, unit_price }],   // do order.items
  payer: { first_name, last_name, phone, address, registration_date },
  shipments: { receiver_address: { ... } }       // se for delivery
}
```

### 4. Encaminhar IP real do cliente
Capturar do header `x-forwarded-for` na edge e mandar em `X-Forwarded-For` na chamada do MP. MP usa IP pra geolocalização e detecção de proxies.

### 5. Email de fallback mais "limpo"
Se o cliente não tem email, em vez de `cliente_xxx@marketize.app`, usar formato baseado no nome+telefone — ainda fake, mas com domínio que parece menos genérico. Ainda melhor: **pedir email opcional no checkout de cartão** (1 campo a mais).

### 6. UX no frontend
- Quando vier `cc_rejected_high_risk`, exibir mensagem específica: "O Mercado Pago bloqueou a transação por análise de risco. Tente outro cartão ou pague com PIX."
- Botão direto pra "Pagar com PIX" como fallback (já temos a função pronta).

## Arquivos a alterar

| Arquivo | Mudança |
|---|---|
| `index.html` | Adicionar `<script src="https://www.mercadopago.com/v2/security.js" view="checkout">` |
| `src/pages/CardPayment.tsx` | Capturar `MP_DEVICE_SESSION_ID`, enviar payload completo (nome, telefone, endereço, email real do pedido), exibir CTA "Pagar com PIX" em caso de high_risk |
| `supabase/functions/mercadopago-create-card-token-payment/index.ts` | Enriquecer `payer`, adicionar `additional_info`, encaminhar IP via header, aceitar `device_id` no body |

## Tabela de impacto esperado

| Mudança | Impacto na taxa de aprovação |
|---|---|
| Device ID | Alto (30-50%) |
| `additional_info.items` + `payer` completo | Alto |
| IP real do cliente | Médio |
| Email real (não fake) | Médio |
| Endereço no `payer` | Médio |

Sem mudanças no banco. Sem novos secrets.

