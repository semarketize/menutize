---
name: Fluxo de Checkout
description: Checkout 100% offline — PIX, Dinheiro ou Cartão pagos na entrega/retirada. Sem gateway online. Para Dinheiro, campo opcional de troco salvo em payment_details.
type: feature
---
# Fluxo de Checkout

## Modelo: pagamento 100% offline (na entrega/retirada)

O checkout **não cobra nada online**. O cliente escolhe a forma de pagamento, e o restaurante recebe no ato da entrega/retirada.

### Rotas
- `/menu/:slug/delivery` e `/menu/:slug/pickup` → cardápio
- `/menu/:slug/delivery/checkout` e `/menu/:slug/pickup/checkout` → finalizar (auto-preenchimento via ViaCEP no delivery)
- `/menu/:slug/mesa` → cardápio (modo somente leitura)
- `/menu/:slug/pedido/:orderId` → tela de acompanhamento (única tela pós-checkout)

### Formas de pagamento (todas offline)
- **PIX (na entrega)** — sem QR no app, cliente paga PIX ao restaurante na hora.
- **Dinheiro** — abre input "Troco para quanto?" (opcional). Salvo em `orders.payment_details` como `{ method_description, needs_change, change_for, change_amount }`. Se vazio → "sem troco".
- **Cartão (na entrega)** — pagamento na maquininha do entregador / balcão.
- **Outro** — quando o restaurante configura `custom_payment_method`.

CPF é **opcional** (apenas para nota fiscal) — não há mais validação obrigatória.

### Após confirmar
Pedido vai direto pra `/menu/:slug/pedido/:orderId` (sem tela intermediária de pagamento). O acompanhamento mostra um banner amarelo com a forma escolhida e, se for dinheiro com troco, o valor a separar.

### O que NÃO existe mais
- Rotas `/pagamento/:orderId` e `/pagamento-cartao/:orderId` — removidas.
- Validações de valor mínimo por método (PIX ≥5, cartão ≥3) — removidas.
- Chamadas a `mercadopago-create-pix-payment` e `mercadopago-create-card-token-payment` — removidas do checkout.
- Script `security.js` do MP no `index.html` — removido.

Veja `mem://funcionalidades/pagamentos-mercadopago` pra detalhes do que ficou preservado caso queira reativar gateway no futuro.
