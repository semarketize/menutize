

# CMV (Custo de Mercadoria Vendida) Completo para Restaurantes

## Visao Geral

O CMV e o principal indicador de saude financeira de um restaurante. Vamos implementar um sistema completo com: cadastro de insumos, fichas tecnicas (receitas) vinculadas aos produtos, calculo automatico do CMV ideal e real, e dashboard de analise.

## Novas Tabelas (3 migrations)

### 1. `ingredients` (Insumos)
Cadastro de todos os insumos comprados pelo restaurante.
- `id`, `restaurant_id`, `name`, `unit` (kg, L, un, g, ml), `cost_per_unit` (custo por unidade de medida), `supplier` (fornecedor opcional), `min_stock` (estoque minimo alerta), `current_stock`, `is_active`, `created_at`, `updated_at`
- RLS: admin do restaurante

### 2. `product_recipes` (Fichas Tecnicas)
Vincula ingredientes a produtos com quantidades exatas.
- `id`, `product_id`, `ingredient_id`, `quantity` (quantidade usada por unidade do produto), `unit`, `created_at`
- RLS: admin do restaurante (join via product -> restaurant_id)

### 3. `stock_purchases` (Compras/Entradas de Estoque)
Registro de compras de insumos para calculo do CMV real.
- `id`, `restaurant_id`, `ingredient_id`, `quantity`, `unit_cost`, `total_cost`, `supplier`, `purchase_date`, `invoice_number` (nota fiscal), `created_at`
- RLS: admin do restaurante

## Nova Pagina: `/admin/cmv`

### Abas da pagina

**1. Insumos** - CRUD completo de ingredientes
- Tabela com nome, unidade, custo unitario, estoque atual, fornecedor
- Dialog para adicionar/editar insumo
- Indicador de estoque baixo (quando < min_stock)

**2. Fichas Tecnicas** - Receitas dos produtos
- Lista de produtos com custo calculado
- Ao clicar em um produto, abre editor de receita: lista de ingredientes + quantidade
- Calculo automatico do custo unitario do produto
- Margem de contribuicao: (preco de venda - custo) / preco de venda

**3. Compras** - Registro de entradas
- Formulario de registro de compra (ingrediente, qtd, custo, fornecedor, NF)
- Historico de compras com filtro por periodo
- Atualiza estoque automaticamente

**4. Analise CMV** - Dashboard
- **CMV Ideal**: calculado pela ficha tecnica x quantidade vendida no periodo
- **CMV Real**: calculado pelas compras de insumos no periodo + variacao de estoque
- **% CMV**: (CMV / Receita Liquida) x 100 — meta ideal: 28-35%
- Grafico de evolucao do CMV % ao longo do tempo
- Ranking de produtos por margem de contribuicao (maior e menor)
- Alertas: produtos com margem negativa, CMV acima de 35%
- Comparativo CMV ideal vs real (gap de desperdicio)

## Integracao com DRE

- O CMV calculado sera adicionado ao DRE como linha "(-) CMV" entre Receita Liquida e Resultado Bruto
- Novo indicador: **Lucro Bruto** = Receita Liquida - CMV
- Nova linha: **Margem Bruta %** = Lucro Bruto / Receita Liquida

## Integracao com Vendas

- Ao registrar um pedido, o sistema calcula o CMV ideal daquele pedido baseado nas fichas tecnicas dos produtos vendidos
- Isso alimenta o calculo de CMV ideal no periodo dos relatorios

## Navegacao

- Novo item no sidebar: "CMV" com icone `Package` no grupo "Negocio"
- Nova rota lazy-loaded em App.tsx

## Arquivos a criar/modificar

1. **Migration SQL** — 3 tabelas + RLS + enable realtime
2. **`src/pages/admin/CMV.tsx`** — Pagina principal com 4 abas
3. **`src/components/admin/IngredientDialog.tsx`** — CRUD de insumos
4. **`src/components/admin/RecipeEditor.tsx`** — Editor de ficha tecnica
5. **`src/components/admin/PurchaseDialog.tsx`** — Registro de compras
6. **`src/components/admin/CMVAnalysis.tsx`** — Dashboard de analise
7. **`src/hooks/useCMV.ts`** — Hook para queries e calculos
8. **`src/App.tsx`** — Nova rota `/admin/cmv`
9. **`src/components/AdminSidebar.tsx`** — Novo item de menu
10. **`src/pages/admin/Reports.tsx`** — Integrar CMV no DRE
11. **`src/lib/export-reports.ts`** — Incluir CMV na exportacao

## Detalhes Tecnicos

- Custo unitario do produto = SUM(ingredient.cost_per_unit * recipe.quantity) para cada ingrediente da ficha tecnica
- CMV Ideal do periodo = SUM(custo_unitario_produto * quantidade_vendida) para todos os pedidos ativos
- CMV Real = Estoque inicial (valor) + Compras do periodo - Estoque final (valor)
- O calculo usa os dados de `orders.items` (JSONB) cruzando com `product_recipes` via `product_id`
- Produtos sem ficha tecnica serao sinalizados como "sem custo definido" na analise

