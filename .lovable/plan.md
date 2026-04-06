## Redesign UI/UX das Paginas Administrativas

### Diagnostico

Apos analisar todos os arquivos, os problemas principais sao:

- **Fonte Nunito** (arredondada) usada globalmente - precisa trocar para Poppins/Montserrat
- **Sidebar**: logo colada nos itens, espacamento insuficiente, visual apertado
- **Layout geral**: cards sem hierarquia visual clara, falta de breathing room
- **Consistencia**: MenuPreview ainda usa `<h1>` manual sem PageHeader
- **Paginas publicas**: manter design atual, apenas trocar fonte

### Plano de Alteracoes

#### 1. Trocar fonte global de Nunito para um estilo Poppins ou Inter

#### 2. Sidebar Admin - melhorar espacamento e visual

- `src/components/AdminSidebar.tsx`:
  - Aumentar espacamento entre logo e itens de menu (padding/margin no GroupLabel)
  - Separador visual sutil entre logo e menu
  - Itens de menu com padding vertical maior (py-2.5 em vez do default)
  - Footer com separador visual do conteudo principal
  - Icones com tamanho consistente (h-5 w-5)

#### 3. AdminLayout - header mais limpo

- `src/components/AdminLayout.tsx`:
  - Header com altura maior (h-16) e melhor espacamento
  - Subtitulo com nome do restaurante (se disponivel)

#### 4. Dashboard - hierarquia visual

- `src/pages/admin/Dashboard.tsx`:
  - Cards de resumo com gradientes sutis nos icones
  - Separacao visual mais clara entre secoes (gap-8)
  - Titulos dos cards de graficos com peso visual

#### 5. Tabelas e Cards - refinamento

- Todas as paginas com tabelas: zebra striping sutil, hover rows mais visiveis
- Cards com border mais sutil e sombra consistente

#### 6. MenuPreview - usar PageHeader

- `src/pages/admin/MenuPreview.tsx`: substituir h1 manual por PageHeader

#### 7. Formularios - inputs mais respiraveis

- `src/pages/admin/Restaurant.tsx`: TabsList responsiva (scroll horizontal em mobile em vez de grid-cols-6 que fica apertado)

### Arquivos Afetados


| Arquivo                           | Acao                     |
| --------------------------------- | ------------------------ |
| `index.html`                      | Trocar font import       |
| `src/index.css`                   | Trocar Nunito → Poppins  |
| `tailwind.config.ts`              | Atualizar fontFamily     |
| `src/components/AdminSidebar.tsx` | Espacamento, separadores |
| `src/components/AdminLayout.tsx`  | Header refinado          |
| `src/pages/admin/Dashboard.tsx`   | Hierarquia visual        |
| `src/pages/admin/MenuPreview.tsx` | Usar PageHeader          |
| `src/pages/admin/Restaurant.tsx`  | TabsList responsiva      |
| `src/pages/admin/Orders.tsx`      | Zebra striping, hover    |
| `src/pages/admin/Products.tsx`    | Zebra striping, hover    |
| `src/pages/admin/Categories.tsx`  | Zebra striping, hover    |


Nenhuma migracao SQL necessaria.