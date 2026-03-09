

## Plano: Redesign do Cardápio Público (Layout Premium)

Baseado nas imagens de referência, o cardápio precisa de uma reformulação visual significativa para atingir o layout premium mostrado.

### 1. Background e CSS global (`src/index.css`)
- Adicionar classe `.menu-bg` com gradiente suave: `background: linear-gradient(135deg, #fff7ed 0%, #fffbeb 50%, #ffedd5 100%)`
- Adicionar classes utilitárias para botões com gradiente laranja

### 2. Header do cardápio (`PublicMenu.tsx`)
- Banner ocupa topo completo com overlay gradiente
- Logo sobreposta ao banner com borda branca e sombra (como nas imagens)
- Nome do restaurante ao lado da logo
- Linha de info: "Ver mais >" link, "Pedido Minimo R$ X" com ícone
- Badge "FECHADO" no canto superior direito (vermelho) quando `manually_closed`
- Ao invés de bloquear a página inteira quando fechado, mostrar um alerta amarelo abaixo da barra de categorias: "Estamos fechados no momento / Nosso delivery nao esta funcionando. Voce pode visualizar o cardapio e fazer seu pedido quando abrirmos!"
- Badge de "Promocoes" com contador no canto direito do header (conta produtos `is_on_sale`)

### 3. CategoryNav (`CategoryNav.tsx`)
- Adicionar tab "Todos" como primeiro item (sempre presente, mostra tudo)
- Adicionar tab "Destaques" com icone estrela (filtra `is_featured`)
- Tabs com estilo: ativa = fundo laranja solido com texto branco; inativa = fundo branco com borda cinza
- Formato pill/rounded-full ao inves de botoes quadrados

### 4. Barra de busca
- Adicionar campo de busca abaixo da CategoryNav: "Buscar no cardapio" com icone Search
- Filtrar produtos em tempo real pelo nome/descricao

### 5. ProductCard - dois layouts (`ProductCard.tsx`)
- **Layout Card (para Destaques em desktop)**: Imagem grande no topo, nome, descricao, preco embaixo. Grid 3 colunas em desktop, scroll horizontal em mobile
- **Layout Lista (para categorias normais)**: Imagem thumbnail a esquerda (80x80 rounded), nome + descricao + preco a direita. Card com fundo branco, borda sutil, cantos arredondados
- Badge "% OFERTA" com icone Percent no canto superior esquerdo da imagem (fundo laranja solido)
- Preco promocional em verde/primary, preco original riscado em cinza ao lado
- Prop `variant: "card" | "list"` para controlar o layout

### 6. Secoes de produtos (`PublicMenu.tsx`)
- "Em Destaque": grid de cards grandes (3 cols desktop, scroll horizontal mobile)
- Categorias normais: lista vertical com ProductCard variant="list", 2 colunas em desktop
- Titulos de secao em uppercase bold com borda inferior sutil

### 7. Footer
- Adicionar footer discreto: "Criado com ❤️ pela Marketize" com link

### 8. CartSidebar (`CartSidebar.tsx`)
- Botao FAB com gradiente laranja (`bg-gradient-to-r from-[#ea580c] to-[#fb923c]`)
- Botao "Finalizar Pedido" com mesmo gradiente

### 9. ProductModal (`ProductModal.tsx`)
- Botao "Adicionar" com gradiente laranja
- Campo de observacoes (textarea) antes do botao de adicionar

### Arquivos impactados:
- `src/index.css` - classes utilitarias do menu
- `src/pages/PublicMenu.tsx` - header, layout, busca, footer, logica de filtro
- `src/components/menu/ProductCard.tsx` - dois layouts (card/list), novo badge
- `src/components/menu/CategoryNav.tsx` - tabs pill, "Todos", "Destaques"
- `src/components/menu/CartSidebar.tsx` - estilo gradiente
- `src/components/menu/ProductModal.tsx` - campo observacoes, botao gradiente

Sem migrations de banco necessarias.

