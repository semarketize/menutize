
## Plano: Compactar Cards de Produto do PDV

### Problema
O card do produto está se esticando verticalmente, ocupando toda a altura disponível do grid. Isso acontece porque o grid usa `flex-1` e os cards herdam essa altura.

### Solução
- Adicionar `content-start` ao grid para que os cards se alinhem ao topo em vez de esticar
- Adicionar `h-fit` ou `self-start` aos cards para que respeitem seu tamanho natural
- Reduzir padding interno e usar layout horizontal (imagem ao lado do texto) para cards mais compactos
- Limitar a altura máxima do card

### Arquivo Afetado

| Arquivo | Alteração |
|---------|-----------|
| `src/components/pos/POSProductGrid.tsx` | Adicionar `content-start` no grid container e layout horizontal compacto nos cards |

Sem mudanças no banco de dados.
