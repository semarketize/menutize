

# Melhorar UX do CMV e Integrar com Todo o Sistema

## Problemas Identificados

1. **Botao "Adicionar Insumo" na ficha tecnica nao faz nada** quando nao existem insumos cadastrados -- confunde o usuario
2. **Falta de orientacao/onboarding** -- nenhuma explicacao de como o CMV funciona ou qual a ordem de cadastro
3. **Tabs de Insumos e Compras sem empty states informativos** -- apenas "Nenhum insumo cadastrado" sem contexto
4. **Ficha tecnica sem dicas visuais** sobre custos, margem ideal, o que significam os valores
5. **Integracao DRE ja existe** mas falta integrar CMV com: Dashboard (KPI de margem bruta) e export PDF/Excel completo
6. **Falta fluxo guiado** -- o usuario precisa saber que primeiro cadastra insumos, depois fichas tecnicas, depois compras

## Plano de Implementacao

### 1. Onboarding/Guia no topo da pagina CMV (`CMV.tsx`)
- Adicionar um card de "Como funciona" com 4 passos numerados (Insumos -> Fichas Tecnicas -> Compras -> Analise)
- Destacar visualmente a etapa atual (ex: se nao tem insumos, destaca passo 1)
- Botao para fechar/minimizar o guia (localStorage)

### 2. Empty States inteligentes em cada aba (`CMV.tsx`)
- **Insumos vazio**: EmptyState com icone, explicacao e botao "Cadastrar primeiro insumo"
- **Fichas Tecnicas**: Se nao tem insumos, mostrar alerta "Cadastre insumos primeiro" com link/botao para aba Insumos. Se tem insumos mas nenhuma ficha, mostrar EmptyState explicativo
- **Compras vazio**: Se nao tem insumos, alerta. Se tem, EmptyState com explicacao de que compras alimentam o CMV Real
- **Analise**: Se nao tem fichas nem compras, mostrar EmptyState explicando pre-requisitos

### 3. RecipeEditor melhorado (`RecipeEditor.tsx`)
- Se `ingredients.length === 0`: desabilitar botao "Adicionar Insumo" e mostrar alerta inline "Cadastre insumos na aba Insumos antes de criar fichas tecnicas"
- Adicionar tooltips/dicas explicando: "Margem ideal para restaurantes: 65-70%", "Custo = soma de todos insumos usados"
- Mostrar badge de status da margem (Otima/Boa/Ruim)

### 4. Dicas contextuais em cada aba (`CMV.tsx`)
- Pequenos cards de dica (Lightbulb icon) com textos como:
  - Insumos: "Cadastre todos os ingredientes que voce compra. O custo por unidade sera atualizado automaticamente a cada compra."
  - Fichas Tecnicas: "Vincule os insumos a cada produto com a quantidade exata usada. Isso calcula o custo unitario e a margem de contribuicao."
  - Compras: "Registre suas compras para calcular o CMV Real e manter o estoque atualizado."
  - Analise: "Compare o CMV Ideal (fichas tecnicas x vendas) com o CMV Real (compras) para identificar desperdicios."

### 5. Integracao com Dashboard (`Dashboard.tsx`)
- Adicionar card de "Margem Bruta" no dashboard quando existem fichas tecnicas cadastradas
- Mostra margem bruta % do dia com indicador de tendencia

### 6. Botoes desabilitados com explicacao (`CMV.tsx`, `PurchaseDialog.tsx`)
- Botao "Nova Compra" desabilitado se nao tem insumos, com tooltip explicando
- Botao "Adicionar Insumo" no RecipeEditor desabilitado com mensagem clara

### Arquivos a modificar
1. `src/pages/admin/CMV.tsx` — Empty states, guia de passos, dicas contextuais, botoes condicionais
2. `src/components/admin/RecipeEditor.tsx` — Alerta quando sem insumos, dicas de margem
3. `src/pages/admin/Dashboard.tsx` — Card de Margem Bruta do CMV
4. `src/hooks/useDashboardStats.ts` — Query para CMV do dia

### Detalhes Tecnicos
- Reutilizar componente `EmptyState` existente para consistencia visual
- Estado de "guia fechado" salvo em `localStorage` com chave `cmv_guide_dismissed`
- Dashboard query de CMV: reutiliza logica do `useMemo` de `Reports.tsx` para calcular margem bruta do dia
- Nenhuma alteracao de schema necessaria

