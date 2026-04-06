

## Melhorias de UI/UX nas Paginas Administrativas

### Diagnostico Atual
As paginas admin funcionam bem mas tem oportunidades claras de melhoria: falta de breadcrumbs/contexto, headers inconsistentes, tabelas sem responsividade mobile, ausencia de empty states visuais, e falta de feedback visual em acoes.

### Plano de Melhorias

#### 1. Componente PageHeader padronizado
Criar `src/components/admin/PageHeader.tsx` com titulo, descricao opcional, e area de acoes (botoes). Substituir os `<h1>` avulsos em todas as paginas por esse componente, garantindo consistencia visual e espacamento.

#### 2. Empty states ilustrados
Criar `src/components/admin/EmptyState.tsx` com icone grande, titulo, descricao e CTA. Usar em Produtos, Categorias, Pedidos e Relatorios quando nao ha dados - substituindo os textos simples cinza atuais.

#### 3. Responsividade das tabelas
- Nas paginas Products, Categories, Orders: envolver `<Table>` em `<ScrollArea>` horizontal para mobile
- Em telas pequenas, ocultar colunas secundarias (ex: imagem, descricao) com classes `hidden md:table-cell`
- Adicionar alternativa de layout em cards para mobile nos Pedidos

#### 4. Cards do Dashboard com micro-animacoes
- Adicionar `transition-all hover:shadow-md hover:-translate-y-0.5` nos summary cards
- Icones com cores mais distintas (verde para vendas, amarelo para pendentes, azul para produtos, roxo para total do mes)
- Adicionar indicador de variacao (seta up/down) quando houver dados comparativos

#### 5. Sidebar melhorada
- Adicionar tooltips nos icones quando sidebar esta colapsada usando `SidebarMenuButton tooltip` prop
- Melhorar visual do item ativo com borda lateral colorida (`border-l-2 border-primary`)
- Adicionar avatar do usuario no footer da sidebar

#### 6. Header contextual
- Atualizar `AdminLayout.tsx` para exibir o titulo da pagina atual no header (breadcrumb simples) em vez do fixo "Painel Administrativo"
- Adicionar nome do restaurante como subtitulo discreto

#### 7. Pagina de Pedidos com Kanban visual
- Adicionar toggle entre visualizacao "Tabela" e "Kanban" (colunas por status)
- Na view Kanban, cards arrastáveis com info resumida do pedido
- Manter tabela como default, Kanban como alternativa

#### 8. Melhorias em formularios (Restaurant.tsx)
- Adicionar indicador de progresso nas tabs (check nos tabs ja preenchidos)
- Toast de confirmacao mais proeminente ao salvar
- Botao "Salvar" fixo no bottom em mobile (sticky)

#### 9. Skeleton loading consistente
- Substituir o spinner generico `<Loader2>` por Skeletons que espelham o layout real em Dashboard, Products, Categories e Orders

#### 10. Pagina de Perfil
- Adicionar card com informacoes da conta (email, data de criacao)
- Melhorar layout do avatar com preview circular maior

---

### Arquivos Afetados

| Arquivo | Acao |
|---------|------|
| `src/components/admin/PageHeader.tsx` | Novo |
| `src/components/admin/EmptyState.tsx` | Novo |
| `src/components/AdminLayout.tsx` | Editar - header contextual |
| `src/components/AdminSidebar.tsx` | Editar - tooltips, borda ativa, avatar |
| `src/pages/admin/Dashboard.tsx` | Editar - cards, skeletons |
| `src/pages/admin/Orders.tsx` | Editar - responsividade, PageHeader |
| `src/pages/admin/Products.tsx` | Editar - responsividade, empty state, PageHeader |
| `src/pages/admin/Categories.tsx` | Editar - responsividade, empty state, PageHeader |
| `src/pages/admin/Reports.tsx` | Editar - PageHeader |
| `src/pages/admin/Restaurant.tsx` | Editar - sticky save, PageHeader |
| `src/pages/admin/Profile.tsx` | Editar - layout melhorado |
| `src/pages/admin/TableQRCodes.tsx` | Editar - PageHeader |
| `src/pages/admin/WaiterMode.tsx` | Editar - PageHeader |

Nenhuma migracao SQL necessaria.

