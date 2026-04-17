

## Objetivo
Simplificar para **pagamento na entrega/retirada**. Remover qualquer cobrança online (PIX MP, Cartão MP). O cliente escolhe **PIX, Dinheiro ou Cartão** e paga no ato da entrega/retirada. Para Dinheiro, abrir campo opcional de troco.

## Fluxo final do cliente
1. Cliente preenche dados → escolhe forma de pagamento.
2. **PIX** → "Pague PIX direto pro restaurante na entrega/retirada" (sem QR no app).
3. **Dinheiro** → abre campo "Troco para quanto? (opcional)".
4. **Cartão** → "Pagamento na maquininha do entregador / no balcão".
5. Pedido vai direto pra tela de acompanhamento. Sem rota de pagamento.

## Mudanças

### 1. `src/pages/Checkout.tsx`
- Remover validações de "PIX mín R$5" e "Cartão mín R$3" (não há cobrança online).
- Remover bloco que chama `mercadopago-create-pix-payment` e o redirect `/pagamento/:orderId`.
- Remover bloco que redireciona para `/pagamento-cartao/:orderId`.
- Remover lógica de CPF obrigatório p/ PIX/Cartão (não cobra online → CPF deixa de ser exigido). Mantém campo CPF opcional para nota.
- Adicionar campo `change_for` (troco para) no schema delivery+pickup, condicional a `payment_method === "cash"`.
- Salvar `change_for` em `orders.payment_details` (jsonb) → `{ change_for: 50, change_amount: 50 - total }`. Se vazio = "sem troco".
- Atualizar labels: PIX → "PIX (na entrega)", Cartão → "Cartão (na entrega)", Dinheiro mantém.

### 2. `src/App.tsx`
- Remover rotas `/menu/:slug/pagamento/:orderId` e `/menu/:slug/pagamento-cartao/:orderId`.
- Remover imports lazy de `PixPayment` e `CardPayment`.

### 3. `src/pages/admin/Orders.tsx` e `OrderTracking.tsx`
- Exibir info de troco quando `payment_method = cash` e `payment_details.change_for` existir: "Troco para R$ 50,00 (devolver R$ 12,50)".
- Sem ações de "verificar pagamento" / "PIX gerado".

### 4. `index.html`
- Remover script `security.js` do Mercado Pago (não usamos mais MP).

### 5. Edge Functions (manter código mas desabilitar)
- **Não vou deletar** as edge functions `mercadopago-*` (caso queira reativar no futuro). Ficam órfãs sem uso. Sem impacto.
- **Não vou deletar** `src/pages/PixPayment.tsx` e `CardPayment.tsx` (mesma razão — código preservado para reativação futura).

### 6. Memória do projeto
- Atualizar `mem://funcionalidades/pagamentos-mercadopago.md` → marcar como "DESATIVADO temporariamente" + nota explicando o motivo (complexidade + nota 75 MP).
- Atualizar `mem://funcionalidades/fluxo-de-checkout.md` → registrar que pagamento é 100% offline (na entrega/retirada).

## O que NÃO muda
- PDV (`PaymentDialog.tsx`) continua igual — é venda presencial, não tem MP.
- Pedidos no admin, KDS, garçom, fiado — sem mudança.
- Schema do banco — sem migration. `payment_details` (jsonb) já existe.

## Após implementar
- Faça um pedido teste delivery → escolha "Dinheiro" → coloque troco para R$ 50 → confirme → veja no `/admin/pedidos` se aparece "Troco para R$ 50,00".
- Repita com PIX e Cartão para garantir que vai direto pra tela de acompanhamento sem passar por tela de pagamento.

