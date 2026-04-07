

## Validação de delivery_mode e escolha Entrega/Retirada no cardápio

### Contexto
- O restaurante tem `delivery_mode`: `"delivery"`, `"pickup"`, `"both"` ou `"dine_in_only"` (conforme enum no DB)
- Atualmente, as rotas `/menu/:slug/delivery` e `/menu/:slug/mesa` não validam se o modo é compatível
- No cardápio delivery, não há opção para o cliente alternar entre entrega e retirada
- No cardápio mesa (`dine_in`), é apenas visualização — sem carrinho/pedido

### Alterações

**1. MenuLayout.tsx — Validar delivery_mode e redirecionar**
- Após carregar o restaurante, verificar `restaurant.delivery_mode`:
  - Se rota é `/delivery` mas modo é `"dine_in_only"` → redirecionar para `/mesa`
  - Se rota é `/mesa` mas modo é somente delivery → redirecionar para `/delivery`
  - Se modo é `"delivery"` (só entrega, sem retirada) ou `"pickup"` (só retirada) → permitir a rota `/delivery` mas forçar o orderType correto
  - Se modo é `"both"` → permitir rota `/delivery` com seletor de entrega/retirada

**2. CartContext.tsx — Tornar orderType mutável**
- Adicionar `setOrderType` ao contexto para permitir alternância entre `"delivery"` e `"pickup"` (novo valor) dentro da mesma sessão
- Nota: internamente, `"pickup"` será tratado como variante de delivery (sem endereço, sem taxa)

**3. PublicMenu.tsx — Seletor Entrega/Retirada**
- No header do cardápio (onde atualmente mostra "Entrega" ou "Retirada" fixo), transformar em toggle clicável quando `delivery_mode === "both"`
- UI: dois botões pill/segmented control (`Entrega | Retirada`) com ícones Truck e Store
- Quando `delivery_mode` é apenas `"delivery"` ou `"pickup"`, mostrar fixo sem toggle
- No modo `dine_in` (mesa): esconder carrinho, esconder botão "Ver sacola", mostrar apenas cardápio de visualização

**4. PublicMenu.tsx — Modo mesa como somente visualização**
- Quando `orderType === "dine_in"`:
  - Não mostrar CartSidebar
  - Não mostrar MobileBottomNav (ou mostrar sem ícone do carrinho)
  - ProductModal abre para ver detalhes mas sem botão "Adicionar ao carrinho"
  - Mostrar badge "Cardápio Digital" no header

**5. Checkout.tsx — Adaptar para pickup**
- Quando orderType é pickup: não exigir endereço/CEP, não cobrar taxa de entrega
- Mostrar campos apropriados (nome, telefone, pagamento, observações)

**6. CartSidebar.tsx — Mostrar modo selecionado**
- No resumo do carrinho, indicar se é "Entrega" ou "Retirada"

### Arquivos alterados
1. `src/pages/MenuLayout.tsx` — Validação de delivery_mode + redirecionamento
2. `src/contexts/CartContext.tsx` — orderType mutável com `setOrderType`
3. `src/pages/PublicMenu.tsx` — Toggle entrega/retirada + modo visualização mesa
4. `src/components/menu/ProductModal.tsx` — Esconder botão adicionar no modo mesa
5. `src/components/menu/CartSidebar.tsx` — Indicar modo + esconder no dine_in
6. `src/pages/Checkout.tsx` — Adaptar formulário para pickup vs delivery

