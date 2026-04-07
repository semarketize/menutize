

## Melhorias de UI nas Páginas Administrativas

### Diagnóstico Atual
As páginas admin funcionam bem mas seguem um visual flat e uniforme — cards brancos simples, tabelas sem hierarquia visual clara, header minimalista sem personalidade. Falta polimento para transmitir profissionalismo.

### Melhorias Propostas

#### 1. Header do Admin Layout com mais presença
- Adicionar breadcrumbs sutis e avatar do usuario no header
- Gradiente sutil no header (warm-brown -> transparent) para dar profundidade
- Adicionar um indicador visual de status do restaurante (aberto/fechado) no header

#### 2. Dashboard — Cards com gradientes e micro-animações
- Cards de resumo com gradiente sutil no fundo do icone (em vez de cor chapada)
- Adicionar indicadores de variação (setas up/down com % vs ontem)
- Gráfico de vendas com gradient fill mais suave e cursor customizado
- Seção de pedidos recentes com avatar/iniciais do cliente e timeline visual

#### 3. Tabelas refinadas (Products, Categories, Orders)
- Remover zebra striping (bg-muted/30) e usar hover highlight mais suave
- Adicionar bordas arredondadas nas linhas com gap entre elas (card-style rows)
- Badges de status com dot indicator colorido (bolinha + texto) em vez de badges sólidos
- Thumbnails de produtos com aspect-ratio consistente e fallback com ícone
- Ações com tooltip e transição de opacidade

#### 4. Filtros e controles
- Barra de filtros com fundo card sutil e padding, visualmente agrupada
- Search input com ícone animado no focus
- Toggle table/kanban com visual de segmented control mais polido

#### 5. Sidebar refinada
- Adicionar subtle glow/highlight no item ativo
- Separadores entre grupos de menu mais evidentes
- Badge de notificação com pulse animation mais suave
- Logo com transição suave ao colapsar

#### 6. Empty States mais atraentes
- Ilustrações SVG simples em vez de ícone num círculo
- Animação de entrada (fade-in + slide-up)

#### 7. Página de Configurações (Restaurant.tsx)
- Tabs com ícones maiores e descrição curta abaixo do título
- Cards de seção dentro de cada tab com bordas e headers visuais
- Preview ao vivo das cores do tema (mini cardápio inline)

---

### Detalhes Técnicos

**Arquivos a editar:**

| Arquivo | Mudança |
|---------|---------|
| `src/components/AdminLayout.tsx` | Header redesign com gradiente, breadcrumbs, status indicator |
| `src/components/AdminSidebar.tsx` | Active glow, separadores, transições |
| `src/components/admin/PageHeader.tsx` | Animação de entrada, tipografia refinada |
| `src/components/admin/EmptyState.tsx` | SVG illustrations, fade-in animation |
| `src/pages/admin/Dashboard.tsx` | Cards com gradiente, variação %, timeline em pedidos recentes |
| `src/pages/admin/Products.tsx` | Card-style rows, hover, thumbnails melhorados |
| `src/pages/admin/Categories.tsx` | Card-style rows, hover |
| `src/pages/admin/Orders.tsx` | Filtros agrupados, badges refinados, kanban polido |
| `src/pages/admin/Reports.tsx` | Cards com gradiente, gráficos com cores refinadas |
| `src/pages/admin/Restaurant.tsx` | Tabs com ícones+descrição, cards de seção |
| `src/pages/admin/Coupons.tsx` | Mesmas melhorias de tabela |
| `src/pages/admin/Reviews.tsx` | Mesmas melhorias de cards |
| `src/index.css` | Novas utilities CSS (gradientes, animações, glow effects) |

**Abordagem:** Manter a estrutura atual, adicionar classes Tailwind e pequenas animações CSS. Sem mudanças de componentes shadcn/ui base — apenas styling customizado por cima.

**Ordem de implementação:**
1. CSS utilities e animações base (`index.css`)
2. Layout (AdminLayout + Sidebar)
3. Componentes compartilhados (PageHeader, EmptyState)
4. Dashboard
5. Tabelas (Products, Categories, Orders, Coupons)
6. Reports e Reviews
7. Restaurant settings

