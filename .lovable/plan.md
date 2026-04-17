## "Sugestões para você" + Cronômetro de Escassez no Checkout

Duas funcionalidades separadas, ambas pra aumentar ticket médio e taxa de conversão.

---

### Parte 1: Sugestões inteligentes (upsell)

**Onde aparece:** Carrinho lateral (`CartSidebar`) E topo do Checkout, antes do resumo. Em ambos: carrossel horizontal com 3-5 produtos no máximo, cards compactos com botão "+" pra adicionar 1-clique (sem abrir modal, se o produto não tem opções; com modal se tiver).

**Estratégia de seleção (tudo client-side, sem nova tabela):**

1. **Categorias complementares** primeiro: se o carrinho tem produto da categoria X, sugerir produtos das categorias Y mais comuns "ao lado" (bebidas, sobremesas*, acompanhamentos, combos). Detecção: pegar todas as categorias presentes no cardápio que **não estão no carrinho ainda** e priorizar:
  - Categorias com nome contendo termos de upsell típicos: `bebida`, `drink`, `suco`, `refri`, `sobremesa`, `dessert`, `acompanha`, `extra`, `adicional`, `porção`, `entrada`.
  - Caso não bata em nenhum termo, usar simplesmente todas as outras categorias.
2. **Em destaque** (`is_featured=true`) ganham boost no ranking.
3. **Em promoção ativa hoje** (reusar `isSaleActiveToday` de `src/lib/sale-utils.ts`) ganham boost extra + badge "OFERTA".
4. Filtrar fora: produtos já no carrinho, pausados (`is_paused`), inativos, sem estoque (`stock_enabled && stock_quantity<=0`), e combos (combos têm fluxo próprio que exige modal — manter de fora pra não complicar o "1-clique").
5. Embaralhar dentro de cada bucket pra rotacionar sugestões entre visitas.
6. Limitar a 5 itens.

**Implementação:**

- Novo hook `src/hooks/useUpsellSuggestions.ts` — recebe `restaurantId`, `cartItems`, retorna `Product[]`. Reusa `usePublicMenuData` (cache já quente, zero requests adicionais).
- Novo componente `src/components/menu/UpsellSuggestions.tsx` — carrossel horizontal estilo iFood (mesma técnica de basis + peek do banner), cards 140px de largura com imagem, nome, preço (verde), badge de oferta se aplicável, e botão "+" no canto. Click no "+" → se produto tem `option_groups` ou `combo_groups`, abre `ProductModal`; senão chama `addItem` direto e dispara micro-toast "Adicionado!".
- Heading: "Que tal adicionar?" com ícone Sparkles.
- Esconder seção se não houver sugestões válidas.

**Inserir em:**

- `CartSidebar.tsx`: depois da lista de itens, antes do `Separator` final do footer.
- `Checkout.tsx`: depois do resumo do pedido (linha ~599), antes do bloco de cupom.

---

### Parte 2: Cronômetro de escassez no checkout

**Conceito:** Banner discreto no topo do checkout: "⏰ **Garante seu pedido agora [04:32]** — depois desse tempo seu carrinho pode expirar". Cronômetro de **5 minutos** que reinicia a cada vez que o usuário entra na página de checkout.

**Comportamento:**

- Persistir `checkout_timer_started_at_<restaurantId>` em `sessionStorage` (não localStorage — escassez só vale na sessão atual).
- Ao montar o Checkout, se não existir ou se já passou >5min, criar novo timestamp.
- Timer roda no client (setInterval 1s) calculando `5min - (now - started)`.
- Quando chega a zero: muda mensagem pra "⚠️ **Atenção:** seu carrinho pode ter sido reservado para outro cliente. Conclua agora!" (cor vermelha pulsante leve). **Não bloqueia checkout** — só pressiona psicologicamente. Bloquear seria furar o pé do restaurante.
- Visual: barra horizontal no topo (acima do `ArrowLeft` voltar), 40px de altura, fundo `primaryColor` com 8% opacity, ícone Clock + texto + tempo em mono bold. Em mobile fica sticky.
- Pode ser desligado por uma flag (constante no arquivo) caso o restaurante decida desativar — sem painel admin nesse primeiro release pra manter escopo enxuto.

**Implementação:**

- Novo componente `src/components/menu/CheckoutScarcityTimer.tsx` com toda a lógica (estado, sessionStorage, formatação mm:ss).
- Inserir em `Checkout.tsx` no topo do conteúdo principal (acima do título "Finalizar Pedido").

---

### Arquivos

**Novos:**

- `src/hooks/useUpsellSuggestions.ts`
- `src/components/menu/UpsellSuggestions.tsx`
- `src/components/menu/CheckoutScarcityTimer.tsx`

**Modificados:**

- `src/components/menu/CartSidebar.tsx` — inserir `<UpsellSuggestions />` antes do footer.
- `src/pages/Checkout.tsx` — inserir `<CheckoutScarcityTimer />` no topo e `<UpsellSuggestions />` antes do cupom.

**Sem mudanças:** banco, RLS, edge functions. Tudo client-side, usando dados já carregados.

---

### Pontos de atenção

- **Performance:** sugestões reusam o cache do `usePublicMenuData` — zero queries novas.
- **Multi-tenant:** sugestões são sempre do `restaurantId` atual (já filtrado pelo hook).
- **UX:** o "1-clique" só funciona pra produtos sem opções; com opções abre o modal pra evitar pedidos com configuração padrão errada.
- **Mobile:** carrossel com peek + scroll horizontal nativo (touch friendly).