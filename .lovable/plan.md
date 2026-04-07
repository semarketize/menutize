## Análise: O que falta para o sistema ficar ideal

Após revisar todo o código do sistema (cardápio público, checkout, rastreamento, painel admin, garçom, etc.), identifiquei as seguintes lacunas organizadas por prioridade:

---

### Prioridade Alta — Funcionalidades essenciais para uso real

**1. Observações do produto não são salvas no pedido**
O campo "Observações" no `ProductModal` coleta o texto, mas nunca passa para o `addItem` do carrinho. O `CartItem` tem o campo `notes`, mas ele não é preenchido. Consequentemente, as observações do cliente (ex: "sem cebola") são perdidas.

**2. Checkout não usa slug — usa restaurantId direto**
O `CartSidebar` navega para `/menu/${restaurantId}/delivery/checkout`, usando o UUID em vez do slug amigável. Isso gera URLs feias e pode causar problemas se o `useResolvedRestaurant` não encontrar por UUID.

**3. Checkout não filtra métodos de pagamento do restaurante**
O formulário de checkout exibe todos os métodos de pagamento fixos (`paymentLabels`), ignorando o `payment_methods` e `custom_payment_method` configurados pelo restaurante.

**4. Estoque não bloqueia compra no cardápio**
Produtos com `stock_enabled = true` e `stock_quantity = 0` continuam aparecendo normalmente no cardápio sem nenhuma indicação de "esgotado" e podem ser adicionados ao carrinho.

**5. Validação de pedido mínimo ausente no checkout**
O restaurante tem `minimum_order_value`, mas o checkout não valida se o subtotal atinge esse valor antes de permitir o envio.

---

### Prioridade Média — Melhorias importantes para operação

**7. Promoções por dia da semana não são aplicadas no cardápio**
Produtos têm `sale_days_of_week` e `sale_always_active`, mas o cardápio público não verifica se hoje é um dia válido para a promoção — sempre mostra o preço de oferta se `is_on_sale` estiver ativo.

**8. Modo de entrega não respeitado na entrada do cardápio**
O restaurante tem `delivery_mode` (apenas delivery, apenas mesa, ambos, etc.), mas não há redirecionamento ou bloqueio quando o cliente acessa uma rota incompatível (ex: acessar `/delivery` quando o restaurante só tem mesa).

**9. Combos não implementados no cardápio público**
Produtos com `is_combo = true` e `combo_groups` existem no banco, mas o `ProductModal` e o `ProductCard` não tratam essa lógica — não é possível montar combos no cardápio.

---

### Prioridade Baixa — Polimento e qualidade de vida

**10. Persistência do carrinho entre recarregamentos**
O carrinho é armazenado apenas em `useState` e se perde ao recarregar a página. Usar `localStorage` ou `sessionStorage` resolveria isso.

**11. Máscara de telefone e CEP no checkout**
O projeto tem `src/lib/masks.ts` com funções de máscara, mas o checkout não as aplica nos campos de telefone e CEP.

**12. Paginação de pedidos no admin**
A query de pedidos usa `limit(200)`. Para restaurantes com alto volume, falta paginação ou scroll infinito.

---

### Resumo de impacto


| #   | Item                         | Impacto                                        |
| --- | ---------------------------- | ---------------------------------------------- |
| 1   | Observações perdidas         | Cliente frustrado, cozinha sem info            |
| 2   | URL com UUID                 | UX ruim, links não compartilháveis             |
| 3   | Pagamentos não filtrados     | Cliente vê opções que o restaurante não aceita |
| 4   | Estoque ignorado             | Vendas de produtos indisponíveis               |
| 5   | Pedido mínimo não validado   | Pedidos abaixo do mínimo passam                |
| 6   | Notificação WhatsApp         | Operação manual, cliente sem feedback          |
| 7   | Promoções por dia            | Preço errado em dias sem promoção              |
| 8   | Modo delivery não respeitado | Acesso a fluxos indisponíveis                  |
| 9   | Combos não funcionam         | Recurso configurável mas inútil                |
| 10  | Carrinho volátil             | Perda de itens ao recarregar                   |
| 11  | Máscaras ausentes            | Dados mal formatados                           |
| 12  | Paginação                    | Performance com muitos pedidos                 |


Deseja que eu implemente algum desses itens? Posso começar pelos de prioridade alta (1-5) que são os mais críticos para o uso real do sistema.