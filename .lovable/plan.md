
Plan: redesign do "Que tal adicionar?" no carrinho.

Mudanças em `src/components/menu/UpsellSuggestions.tsx`:

1. **Header**: remover ícone `Sparkles`. Trocar texto "Que tal adicionar?" por "Sugestões para você:".

2. **Card redesign**: remover o botão flutuante (FAB) com ícone `Settings2`/`Plus` sobreposto à imagem. Em vez disso, abaixo do nome e preço, adicionar um botão **"Adicionar"** ocupando largura total, com a cor primária do tema.

3. **Estrutura do card** (de cima para baixo):
   - Imagem (aspect-square) — sem FAB sobreposto, mantém só badge "Oferta" se aplicável
   - Nome do produto (line-clamp-2)
   - Preço com prefixo "A partir de" quando tem variações
   - Botão "Adicionar" full-width (cor primária, texto branco, altura compacta ~32px)

4. **Interação**: o card inteiro continua clicável (mantém a área de toque grande). O botão "Adicionar" embaixo serve como CTA visual claro — clicar nele dispara o mesmo `handleAdd`. Usar `pointer-events-none` no botão visual para que o click do card-button continue funcionando como antes (sem duplicar handlers).

5. **Imports**: remover `Sparkles`, `Plus`, `Settings2` do lucide-react (não usados mais).

Sem mudanças em outros arquivos. Sem mudanças no hook de sugestões nem no `ProductModal`.
