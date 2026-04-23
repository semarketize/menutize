
Objetivo: adicionar filtros de período no SuperDashboard com opções 7/30/60/90 dias, Máximo e Personalizado, fazendo com que KPIs e gráficos sejam recalculados com base na seleção e no período anterior equivalente para comparativos.

1. Expandir a modelagem de período no hook do superadmin
- Atualizar `src/hooks/useSuperAdmin.ts` para aceitar um filtro estruturado em vez de usar janelas fixas.
- Criar tipos para:
  - presets: `7d`, `30d`, `60d`, `90d`, `max`, `custom`
  - intervalo resolvido: `startDate`, `endDate`, `previousStartDate`, `previousEndDate`
- Padronizar a regra de comparação:
  - 7/30/60/90 dias: comparar com a janela imediatamente anterior de mesmo tamanho
  - Personalizado: comparar com uma janela anterior de mesma duração
  - Máximo: exibir acumulado total e desativar/ajustar crescimento comparativo quando não houver base equivalente confiável

2. Recalcular KPIs com base no filtro selecionado
- Refazer `useSuperDashboard` para calcular, a partir do período ativo:
  - restaurantes ativos
  - GMV no período
  - pedidos no período
  - ticket médio no período
  - crescimento percentual versus período anterior
  - indicador “hoje” apenas quando fizer sentido visualmente, ou substituir por “Pedidos no período” para manter coerência
- Ajustar `queryKey` do React Query para incluir o filtro de período e evitar cache incorreto.

3. Recalcular gráficos de apoio conforme a janela
- Fazer o gráfico diário usar o período selecionado:
  - 7/30/60/90 dias: série diária
  - Personalizado curto: série diária
  - Máximo: série agregada por mês se necessário para manter legibilidade
- Recalcular:
  - `GMV diário`
  - `Pedidos por dia`
- Garantir preenchimento de datas sem pedidos para não “quebrar” a linha/colunas.

4. Adicionar a UI de filtro no SuperDashboard
- Atualizar `src/pages/superadmin/SuperDashboard.tsx` para incluir um seletor de período no topo, alinhado ao padrão já usado em `SuperAdoption`.
- Opções:
  - Últimos 7 dias
  - Últimos 30 dias
  - Últimos 60 dias
  - Últimos 90 dias
  - Máximo
  - Personalizado

5. Implementar o fluxo de período personalizado
- Quando o usuário escolher “Personalizado”, exibir controles de data inicial e final.
- Usar componentes já existentes do design system:
  - `Popover`
  - `Calendar`
  - `Button`
- Aplicar a correção necessária no calendário com `pointer-events-auto` para garantir interação dentro do popover.
- Validar regras:
  - data inicial obrigatória
  - data final obrigatória
  - fim não pode ser anterior ao início
  - limitar a seleção para não gerar estado inválido

6. Ajustar textos e rótulos do dashboard
- Atualizar descrições dos cards e dos gráficos para refletirem o período ativo.
- Exemplos:
  - “GMV 30 dias” passa a ser dinâmico
  - “Comparado ao período anterior” passa a usar rótulo consistente conforme o filtro
- Exibir um resumo do intervalo selecionado no topo, especialmente em “Personalizado” e “Máximo”.

7. Tratar estados especiais e UX
- Definir comportamento para casos sem dados:
  - cards zerados
  - gráficos vazios com mensagem contextual
- Tratar “Máximo” com UX executiva:
  - crescimento pode virar “N/D” ou ser comparado contra período anterior equivalente apenas se a base permitir com clareza
- Manter a experiência fluida sem fallback global pesado.

8. Validar compatibilidade visual e de arquitetura
- Seguir o padrão visual do superadmin já presente em `SuperDashboard` e `SuperAdoption`.
- Garantir que a solução funcione sem alterar arquivos auto-gerados.
- Confirmar que o hook continue usando apenas dados permitidos pelas políticas atuais de acesso global do superadmin.

Arquivos principais
- `src/hooks/useSuperAdmin.ts`
- `src/pages/superadmin/SuperDashboard.tsx`
- `src/components/ui/calendar.tsx` (ajuste de interatividade, se ainda não estiver aplicado)

Resultado esperado
- O usuário consegue alternar entre 7/30/60/90 dias, Máximo e Personalizado.
- Todos os KPIs do dashboard passam a refletir exatamente o período selecionado.
- Os gráficos acompanham a mesma janela temporal.
- O comparativo de crescimento passa a ser coerente com o período ativo.
- O dashboard fica mais analítico, flexível e útil para leitura executiva real.

Detalhes técnicos
```text
Filtro selecionado
→ resolve janela atual
→ resolve janela anterior equivalente
→ recalcula KPIs
→ recalcula chartData
→ atualiza labels dinâmicas

Presets
- 7d  => últimos 7 dias vs 7 dias anteriores
- 30d => últimos 30 dias vs 30 dias anteriores
- 60d => últimos 60 dias vs 60 dias anteriores
- 90d => últimos 90 dias vs 90 dias anteriores
- max => base histórica completa
- custom => intervalo escolhido vs janela anterior com mesma duração
```
