

## Trocar Poppins por font stack do sistema

Remover todas as referências ao Google Fonts (Poppins) e usar uma stack de fontes nativas do sistema operacional — Inter/system-ui no macOS, Segoe UI no Windows, Roboto no Android. Resultado: zero requisições externas para fontes, carregamento instantâneo.

### Mudanças

**1. `tailwind.config.ts` (linha 17)**
- Trocar `['Poppins', 'sans-serif']` por:
  `['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif']`

**2. `index.html` (linhas 11-14)**
- Remover as 4 linhas de `<link>` do Google Fonts (preconnect + preload + stylesheet)

**3. `src/index.css` (linhas 1, 103)**
- Remover comentário sobre Poppins (linha 1)
- Remover `font-family: 'Poppins', sans-serif;` (linha 103) — o Tailwind `font-sans` já cobre

3 arquivos, ~8 linhas removidas/alteradas. Nenhuma requisição externa para fontes.

