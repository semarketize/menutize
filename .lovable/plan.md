

## Plano: Redesign Visual e UX do PDV

### Problemas Identificados (via screenshot)
1. **Cards de produto muito grandes** — ocupam espaço demais, com hover laranja cobrindo tudo (feio)
2. **Grid de produtos com pouca densidade** — poucos produtos visíveis por vez
3. **Carrinho lateral sem personalidade** — visual básico, sem hierarquia clara
4. **Header do PDV simples demais** — pouca diferenciação visual
5. **Estado vazio do carrinho** — texto simples sem ilustração

### Mudanças Propostas

**1. POSProductGrid — Cards compactos e elegantes**
- Reduzir tamanho dos cards (imagem 48x48 em vez de 64x64)
- Hover sutil: `hover:border-primary/50 hover:shadow-sm` em vez do `hover:bg-accent` que pinta tudo de laranja
- Grid mais denso: `grid-cols-3 sm:grid-cols-4 md:grid-cols-5`
- Placeholder sem imagem: ícone de utensílios em vez de texto "Sem img"
- Badge de promoção discreta no canto

**2. POSCart — Carrinho mais polido**
- Header com fundo sutil (`bg-muted/50`) e contagem de itens
- Estado vazio com ícone de carrinho grande e texto convidativo
- Itens com layout mais limpo, separadores sutis
- Área de totais com destaque visual (fundo primário no total)
- Botão "Finalizar Venda" com cor de destaque e ícone

**3. Header do PDV — Mais profissional**
- Nome do operador com avatar small
- Badge do caixa com cor verde quando aberto
- Alerta de caixa fechado mais discreto (banner slim)

**4. Tela de Seleção de Operador — Mais acolhedora**
- Título melhor, subtítulo explicativo
- Cards maiores com avatar colorido

### Arquivos Afetados

| Arquivo | Alteração |
|---------|-----------|
| `src/components/pos/POSProductGrid.tsx` | Cards compactos, hover sutil, grid denso, ícone placeholder |
| `src/components/pos/POSCart.tsx` | Visual polido, estado vazio melhor, totais destacados |
| `src/pages/admin/POS.tsx` | Header refinado, banner de caixa fechado mais discreto |
| `src/components/pos/OperatorSelector.tsx` | Layout mais acolhedor |

Nenhuma mudança no banco de dados.

