
## Refinar UX de variações no carrossel "Que tal adicionar?"

A implementação atual **já funciona** com variações: quando o produto tem `option_groups` ou `combo_groups`, o botão "+" abre o `ProductModal` (que tem todo o suporte completo a escolhas, combos, observações e quantidade). O que falta é deixar a experiência mais clara e agradável.

### Problemas atuais
1. **Sem aviso visual**: o card não mostra que o produto tem variações — usuário clica no "+" esperando 1-clique e é "surpreendido" pelo modal.
2. **Botão genérico**: ícone "+" é o mesmo para 1-clique e para abrir modal, perdendo affordance.
3. **Toast confuso**: ao salvar do modal, o sucesso já é tratado pelo próprio `ProductModal` — sem fricção, mas o cart sheet (se aberto) não fecha/avança.
4. **Preço base pode enganar**: produtos com opções têm preço final maior, mas o card mostra só o preço base.

### Solução

**No card do carrossel (`UpsellSuggestions.tsx`):**

1. **Detectar `hasOptions(product)` no render** e usar essa flag para:
   - Trocar o ícone do botão de `Plus` para `Settings2` (ou `ChevronRight`) quando tem variações — sinaliza "vai abrir mais opções".
   - Adicionar prefixo `"A partir de "` antes do preço quando tem variações (padrão iFood/Rappi).
   - Mudar o `aria-label` para `"Escolher opções de {nome}"` em vez de `"Adicionar {nome}"`.

2. **Tornar o card inteiro clicável** (não só o botão) — área de toque maior melhora UX mobile. Click em qualquer parte do card chama `handleAdd`. O botão visual continua como affordance.

3. **Callback `onAdded` também dispara após salvar do modal**: hoje só dispara no caminho 1-clique. Vamos passar `onAdded` para o `onOpenChange` do modal — quando o modal fecha **após uma adição bem-sucedida**, fechar o cart sheet também.
   - Detecção: comparar `items.length` antes/depois (se aumentou, foi adição). Salvar contagem no `useRef` ao abrir o modal.

4. **Animação de entrada do modal**: o `ProductModal` já tem fade-in + zoom (Radix Dialog padrão do projeto). Sem mudanças necessárias aqui.

5. **Feedback visual no card durante "loading"** (opcional, leve): scale-down + opacity ao clicar para indicar tap. Já temos `active:scale-90` no botão; vamos estender pro card todo via `active:scale-[0.98]`.

### Mudanças

**Modificado:**
- `src/components/menu/UpsellSuggestions.tsx`:
  - Importar `Settings2` do lucide-react.
  - Calcular `needsOptions = hasOptions(product)` por item no map.
  - Card como `<button>` ou `<div role="button">` clicável inteiro.
  - Ícone do FAB condicional: `needsOptions ? Settings2 : Plus`.
  - Prefixo `"A partir de"` quando `needsOptions`.
  - Aria-label condicional.
  - Tracking de `items.length` via ref para chamar `onAdded` quando modal fecha após adição.

**Sem mudanças:**
- `ProductModal.tsx` — já lida perfeitamente com tudo (variações, combos, quantidade, observações, edição de promoções, animações).
- Hook de sugestões — não precisa mudar.
- Cart/Checkout — integração existente já é compatível.

### Pontos de atenção

- **Combos**: o filtro do hook (`useUpsellSuggestions`) hoje exclui combos (`p.is_combo` → `false`). Como o `ProductModal` suporta combos perfeitamente, **vou remover essa exclusão** — combos com `combo_groups` configurados vão abrir o modal igual produtos com opções, ampliando o leque de upsell.
- **Acessibilidade**: card-button precisa de `type="button"`, role correto, e o botão visual interno deve usar `pointer-events-none` para não duplicar o click.
- **Não quebra mobile**: tap na imagem ou no nome agora também abre — mais natural que mirar no botão pequeno.
