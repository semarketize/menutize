
## Refinar Carrossel de Banners — Estilo iFood

Remover autoplay e dots, tornar o swipe manual com "peek" claro do próximo banner e espaçamento consistente entre slides (incluindo entre o último e o primeiro no loop).

### Problemas atuais
1. **Autoplay** rolando sozinho — usuário não pediu, atrapalha leitura.
2. **Dots** poluindo abaixo — desnecessário em UX iFood-style.
3. **Espaçamento inconsistente**: usa `pr-2` + `last:pr-0`, então no loop o último gruda no primeiro (sem gap).
4. **Peek do próximo banner** (~8%) tímido e sem gap visual claro — parece "colado", não "espreitando".

### Solução

**Comportamento:**
- Remover plugin `embla-carousel-autoplay` da inicialização (manter dependência instalada caso volte no futuro).
- Remover bloco de dots (`scrollSnaps`).
- Manter loop infinito (`loop: true`) para swipe contínuo nos dois sentidos.
- Adicionar `dragFree: false` + `align: "start"` para snap limpo em cada banner.

**Layout (peek + gap consistente):**
- Trocar padding-right por **gap real via translate**: cada slide ocupa `~88%` da largura e o container usa `gap` (margin-left negativo no track + padding-left em cada slide), padrão recomendado pelo Embla.
- Resultado: gap idêntico entre **todos** os pares de slides, inclusive no wrap-around do loop.
- Peek de ~12% no lado direito (revela borda do próximo banner com gap visível).

**Estrutura proposta:**
```text
[ Banner 1 (88%) ] gap [ Banner 2 peek ] →   ← arrasta
                ...
[ Banner N (88%) ] gap [ Banner 1 peek ]    ← loop sem grude
```

**Affordance visual (opcional, leve):**
- Pequeno gradient fade na borda direita do container (`pointer-events-none`) reforçando "tem mais ali" sem poluir.

### Mudanças técnicas em `PromoBannerCarousel.tsx`
1. Remover import e uso de `Autoplay`.
2. Remover `useState` de `selectedIndex` / `scrollSnaps` e o `useEffect` que escuta `select`.
3. Trocar opções do Embla para: `{ loop: true, align: "start", containScroll: false, dragFree: false }` (containScroll desligado é necessário para o loop "respirar" corretamente quando há poucos slides).
4. Track: `flex -ml-3` (gap negativo).
5. Cada slide: `pl-3 basis-[88%] sm:basis-[90%] md:basis-[75%]` para responsividade (em desktop wider mostra mais peek).
6. Remover bloco de dots no final do JSX.
7. Manter cursor `grab`/`grabbing` para indicar que é arrastável.

### Edge case: 1 único banner
- Se houver apenas 1 banner, desativar `loop` automaticamente (Embla loga warning) e usar `basis-full` (sem peek, pois não há próximo).

### Arquivos
**Modificados:**
- `src/components/menu/PromoBannerCarousel.tsx` — refatorar opções, layout de gap e remover autoplay/dots.

**Sem mudanças:** banco, hooks, admin, tracking de cliques.
