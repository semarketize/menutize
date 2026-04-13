

## Personalizar cores do cardápio público com as cores do restaurante

### Situação atual

O banco de dados já armazena `theme_primary_color` e `theme_secondary_color` por restaurante, e o admin já pode editá-las na aba "Aparência". Porém, essas cores **não são aplicadas** no cardápio público — tudo está hardcoded como `orange-600`, `orange-500`, etc.

### Regras de design (conforme solicitado)

| Elemento | Comportamento |
|---|---|
| Fundo da página | Sempre **branco** (fixo) |
| Cor do preço | Sempre **verde** (fixo) |
| Botões, pills, toggles, hovers, badges, ícones de destaque | Usam a **cor primária** do restaurante |
| Gradientes, efeitos secundários | Usam a **cor secundária** do restaurante |

### Como funciona

Quando o cardápio público carrega os dados do restaurante, injeta CSS custom properties (`--menu-primary`, `--menu-secondary`) no container raiz do menu. Todos os componentes públicos passam a usar essas variáveis via `style` inline em vez de classes Tailwind hardcoded.

### Componentes afetados

1. **`PublicMenu.tsx`** — Define as CSS variables no container. Aplica cor primária em:
   - Banner fallback (gradiente)
   - Logo fallback (fundo)
   - Badge "ABERTO"
   - Link "Ver mais" hover
   - Toggle delivery/pickup (ativo)
   - Loader (ícone de carregamento)

2. **`CategoryNav.tsx`** — Pill ativa usa cor primária (via prop `primaryColor`)

3. **`ProductCard.tsx`** — Hover no nome do produto usa cor primária (via prop `primaryColor`)

4. **`CartSidebar.tsx`** — Botão flutuante e botão "Finalizar Pedido" usam gradiente primário/secundário

5. **`ProductModal.tsx`** — Botão "Adicionar ao Carrinho", bordas de opção selecionada, ícone de combo usam cor primária

6. **`MobileBottomNav.tsx`** — Hover dos ícones usa cor primária

7. **`WhatsAppFAB.tsx`** — Mantém verde (WhatsApp), sem alteração

### Detalhes técnicos

- As cores são passadas como props (`primaryColor`, `secondaryColor`) aos componentes filhos, ou lidas via CSS variables
- Usamos `style={{ backgroundColor: primaryColor }}` em vez de classes Tailwind para cores dinâmicas
- Criamos uma helper `hexToRgb()` para gerar variantes com opacidade (ex: hover states com `rgba(r,g,b,0.1)`)
- O admin já tem a UI de edição na aba "Aparência" — nenhuma mudança necessária lá
- `theme_bg_color` será **ignorado** no cardápio público (fundo sempre branco, conforme solicitado)

### Resumo de arquivos

| Arquivo | Ação |
|---|---|
| `src/pages/PublicMenu.tsx` | Extrair cores do restaurant, passar como props, aplicar inline styles |
| `src/components/menu/CategoryNav.tsx` | Receber `primaryColor`, aplicar na pill ativa |
| `src/components/menu/ProductCard.tsx` | Receber `primaryColor`, aplicar no hover do nome |
| `src/components/menu/CartSidebar.tsx` | Receber cores via CSS variables, aplicar nos botões |
| `src/components/menu/ProductModal.tsx` | Receber `primaryColor`, aplicar em botões e bordas |
| `src/components/menu/MobileBottomNav.tsx` | Receber `primaryColor`, aplicar nos hovers |
| `src/index.css` | Atualizar `.btn-gradient-orange` e `.category-pill-active` para usar CSS variables com fallback |

