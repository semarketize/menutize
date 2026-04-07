

## Melhorar layout dos status na página de acompanhamento do pedido

### Problema
Os 5 steps de status (Pendente, Confirmado, Preparando, Pronto, Entregue) estão em `flex` horizontal com `flex-1`, e os textos se sobrepõem uns aos outros em telas menores, como visível na screenshot.

### Solução
Redesenhar o progress tracker para usar uma barra de progresso horizontal conectando os ícones, com os labels posicionados de forma que não colidam. Usar abreviações ou layout vertical alternado para evitar sobreposição.

### Alterações

**`src/pages/OrderTracking.tsx`** — Seção Progress Steps (linhas ~201-222)

1. **Conectar os ícones com uma linha de progresso** entre eles (barra horizontal atrás dos círculos) que preenche conforme o status avança — visual mais profissional
2. **Reduzir labels para mobile**: usar `text-[10px]` e `leading-tight` com `text-center` e `w-14` fixo para evitar sobreposição
3. **Labels curtos**: trocar "Confirmado" → "Confirmado" mas usar `whitespace-nowrap` e tamanho fixo por step
4. **Estrutura**: container `relative` com a barra de conexão em `absolute` atrás dos ícones, e os steps em `flex justify-between` com `z-10`

```text
  ●────────●────────●────────●────────●
 Pendente Confirmado Preparando Pronto Entregue
```

5. **Também melhorar os detalhes dos itens** no card "Detalhes do Pedido" — aplicar a mesma lógica de agrupamento por `groupName` que foi feita no carrinho e checkout, para que opções como "Mal Passada" apareçam organizadas por grupo

### Arquivos alterados
1. `src/pages/OrderTracking.tsx` — redesign do progress tracker + detalhes agrupados dos itens

