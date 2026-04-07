

## Melhorias de UI/UX no Painel Administrativo — Inspirado no iFood

Análise baseada no painel do iFood para restaurantes, heurísticas de Nielsen, leis de Fitts, Hick, e princípios de design de interface.

---

### Diagnóstico atual

O painel já tem boas bases: sidebar com ícones, PageHeader consistente, cards com gradientes, Kanban de pedidos, skeletons de loading. Porém há oportunidades claras de melhoria em hierarquia visual, feedback, navegação e densidade de informação.

---

### 1. Sidebar — Melhorar hierarquia e agrupamento

**Problema**: Todos os 11 itens estão em lista plana, sem agrupamento. Viola a Lei de Hick (muitas opções no mesmo nível = mais tempo de decisão).

**Melhoria**:
- Agrupar itens em seções com labels: "Principal" (Dashboard), "Cardápio" (Categorias, Produtos), "Operação" (Pedidos, Modo Garçom, QR Codes), "Negócio" (Cupons, Relatórios, Avaliações), "Conta" (Configurações, Perfil)
- Adicionar separadores visuais entre grupos
- Mostrar o nome do restaurante + logo no topo da sidebar (como o iFood mostra a loja ativa)
- Badge de status (Aberto/Fechado) visível na sidebar ao lado do nome

**Arquivo**: `src/components/AdminSidebar.tsx`

---

### 2. Header — Mais contexto e ações rápidas

**Problema**: O header é minimalista demais. O breadcrumb "Admin > Dashboard" não traz utilidade. Falta acesso rápido a ações frequentes.

**Melhoria**:
- Substituir breadcrumb genérico pelo **nome do restaurante** + status (aberto/fechado) com toggle rápido
- Adicionar **sino de notificações** com badge do contador de pedidos pendentes
- Botão rápido "Abrir Cardápio" que abre o link público do menu em nova aba
- Saudação contextual: "Bom dia, João" baseado no horário

**Arquivo**: `src/components/AdminLayout.tsx`

---

### 3. Dashboard — Actionable insights

**Problema**: Os cards mostram dados estáticos sem comparação temporal. O gráfico não tem contexto. A tabela de pedidos recentes duplica a página de Pedidos.

**Melhorias**:
- Adicionar **variação percentual** nos cards (ex: "+12% vs ontem") — Heurística de Nielsen: Visibilidade do status do sistema
- Card de "Pedidos Pendentes" deve ser **clicável** e levar à página de Pedidos com filtro de pendentes
- Substituir tabela de pedidos recentes por **alertas/ações pendentes**: pedidos aguardando confirmação, produtos sem estoque, avaliações negativas recentes
- Adicionar filtro de período no topo (Hoje / 7 dias / 30 dias)

**Arquivo**: `src/pages/admin/Dashboard.tsx`, `src/hooks/useDashboardStats.ts`

---

### 4. Página de Pedidos — Melhorar fluxo operacional

**Problema**: Operador precisa de cliques demais para avançar status. Sons/alertas visuais fracos para novos pedidos.

**Melhorias**:
- **Auto-refresh** com realtime (já tem infraestrutura) — novos pedidos devem aparecer com animação e som
- No Kanban, tornar os cards **draggable** (arrastar entre colunas para mudar status) — Lei de Fitts
- Adicionar **timer** em cada card mostrando há quanto tempo o pedido está naquele status (urgência visual)
- Pedidos pendentes há mais de X minutos devem ter borda vermelha pulsante
- Botão de ação principal maior no modal de detalhes

**Arquivo**: `src/pages/admin/Orders.tsx`

---

### 5. Página de Produtos — Grid visual como alternativa

**Problema**: Tabela pura dificulta identificação visual dos produtos. No iFood, produtos são mostrados em cards com foto.

**Melhorias**:
- Adicionar **toggle Grid/Tabela** (como já existe Tabela/Kanban nos pedidos)
- Modo Grid: cards com imagem, nome, preço, toggle ativo/pausado
- **Busca** por nome de produto (inexistente hoje)
- **Bulk actions**: selecionar vários e pausar/ativar em massa
- Drag-and-drop para reordenar dentro da categoria

**Arquivo**: `src/pages/admin/Products.tsx`

---

### 6. Toast/Feedback — Mais consistência

**Problema**: Toasts genéricos ("Status atualizado!") sem detalhes. Sem confirmação visual inline.

**Melhorias**:
- Toasts mais descritivos: "Pedido #42 movido para Preparando"
- Animações de transição nos cards do Kanban ao mudar status
- Loading states inline (botão com spinner) ao invés de bloquear toda a tela
- **Undo** em ações destrutivas (excluir produto) — Heurística: Prevenção de erros

---

### 7. Responsividade Mobile

**Problema**: Tabelas com muitas colunas escondidas no mobile. Sidebar usa drawer mas ações são pequenas.

**Melhorias**:
- No mobile, Pedidos deve abrir direto no Kanban (mais touch-friendly)
- Bottom navigation bar no mobile com os 4 itens mais usados (Dashboard, Pedidos, Produtos, Configurações)
- Cards de produto em modo grid no mobile ao invés de tabela

**Arquivo**: `src/components/AdminLayout.tsx`, páginas individuais

---

### 8. Configurações — Wizard progressivo

**Problema**: A página de Configurações (Restaurant.tsx) tem 636 linhas com muitas tabs. Sobrecarga cognitiva.

**Melhorias**:
- Indicador de **completude** no topo: "Seu restaurante está 70% configurado"
- Highlight de campos obrigatórios não preenchidos
- Salvar automaticamente ao sair de cada seção (auto-save)

---

### Prioridade de implementação sugerida

| Prioridade | Melhoria | Impacto |
|---|---|---|
| 1 | Sidebar com agrupamento + nome do restaurante | Alto — navegação é usada 100% do tempo |
| 2 | Dashboard com cards clicáveis + variação % | Alto — primeira tela do admin |
| 3 | Pedidos com timer + animação novo pedido | Alto — tela operacional crítica |
| 4 | Header com saudação + ações rápidas | Médio — contexto e produtividade |
| 5 | Produtos com grid view + busca | Médio — usabilidade do cardápio |
| 6 | Feedback/toasts mais ricos | Médio — percepção de qualidade |
| 7 | Mobile bottom nav | Médio — muitos donos usam celular |
| 8 | Configurações com progresso | Baixo — usado raramente |

---

### Resumo técnico

Todas as mudanças são de frontend (React/Tailwind). Nenhuma alteração de banco de dados é necessária. Os arquivos principais afetados são:
- `AdminSidebar.tsx` — agrupamento, logo do restaurante
- `AdminLayout.tsx` — header contextual, bottom nav mobile
- `Dashboard.tsx` — cards clicáveis, variação %, alertas
- `Orders.tsx` — timer, animação, drag-and-drop
- `Products.tsx` — grid view, busca, bulk actions

Posso implementar essas melhorias em etapas. Qual prioridade você quer atacar primeiro?

