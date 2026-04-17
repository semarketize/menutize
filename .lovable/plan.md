

## Banners Promocionais (Carrossel Estilo iFood)

Adicionar um carrossel de banners promocionais no cardápio público, configurável pelo admin (até 5 ativos), com link clicável que abre na mesma aba.

### Onde aparecerá no cardápio
Entre o **toggle de Entrega/Retirada** e a **lista de produtos** — local natural e com alta visibilidade, sem competir com o banner principal (logo) do topo.

```text
┌──────────────────────────────────┐
│ Banner topo + Logo + Nome        │
├──────────────────────────────────┤
│ Categorias / Busca               │
├──────────────────────────────────┤
│ [Entrega] [Retirada]    Hoje 30m │
├──────────────────────────────────┤
│ ◀ [Banner Promo 1] [Banner 2 ▶│ ← NOVO carrossel
├──────────────────────────────────┤
│ Em Destaque / Produtos           │
└──────────────────────────────────┘
```

### Especificações do Carrossel
- **Proporção:** 16:6 (≈ 1200x450px) — formato horizontal típico iFood/Rappi, nem alto demais nem fino.
- **Comportamento:** Estilo Netflix — cada slide ocupa ~92% da largura, deixando aparecer o início do próximo banner à direita.
- **Autoplay:** Avança a cada 5s, pausa no hover/touch. Loop infinito.
- **Indicadores:** Bolinhas (dots) na base + setas em desktop.
- **Click:** Abre `link_url` na mesma aba (`window.location.href`); se for caminho interno (ex: `/menu/slug?promo=xyz`) usa navegação do React Router.
- **Mobile:** Swipe nativo (já suportado por embla-carousel).
- **Responsivo:** Mantém proporção 16:6 em todas as telas.

### Backend (Supabase)
Nova tabela `menu_banners`:

| Coluna          | Tipo         | Notas                                   |
|-----------------|--------------|-----------------------------------------|
| id              | uuid PK      | gen_random_uuid()                       |
| restaurant_id   | uuid         | FK lógica para restaurants              |
| image_url       | text         | URL do bucket `restaurant-assets`       |
| link_url        | text NULL    | URL externa ou caminho interno          |
| title           | text NULL    | Apenas referência interna (admin)       |
| order_index     | integer      | Ordenação do carrossel                  |
| is_active       | boolean      | Default true                            |
| created_at / updated_at | timestamptz |                                  |

**RLS** (idêntica ao padrão das outras tabelas):
- Admin: gerencia banners do próprio restaurante.
- Public (anon): SELECT apenas `is_active = true`.
- Super admin: tudo.

**Trigger de validação:** limita a 5 banners ativos por restaurante (raise exception se tentar ativar o 6º).

### Painel Admin
Nova subaba **"Banners Promocionais"** dentro de `/admin/restaurant` (próxima a "Marketing"), incluindo:
- Lista visual dos banners cadastrados (preview thumbnail).
- Botão **"Adicionar banner"** (desabilitado se já houver 5 ativos, com aviso).
- Por banner: upload de imagem (com `ImageUpload` existente, sugerindo 1200x450px ≤ 1MB), campo URL de destino opcional, título interno, switch ativo/inativo, botões reordenar (↑↓) e excluir.
- Indicador "X de 5 banners ativos".

### Frontend (Cardápio)
- Novo hook `useMenuBanners(restaurantId)` — fetch público dos banners ativos ordenados.
- Novo componente `<PromoBannerCarousel />` usando `embla-carousel-react` (já instalado) + plugin `embla-carousel-autoplay`.
- Renderizado em `PublicMenu.tsx` somente se houver ≥1 banner ativo e **não estiver em modo `dine_in`** (mesa não tem promo de delivery).
- Lazy carregar imagens dos slides 2+ (`loading="lazy"`) para não impactar LCP. Slide 1 é eager.
- Oculto se cardápio fechado? **Não** — banners continuam visíveis para divulgar promos futuras.

### Detalhes Técnicos
- Validação de `link_url`: aceita `https://...` ou `/...` (caminho interno). Sanitização básica (sem `javascript:`).
- Compressão de imagem no upload (já existe utilitário no projeto).
- Skeleton durante o carregamento dos banners para evitar CLS.
- Adicionar `embla-carousel-autoplay` ao `package.json` (plugin oficial, ~3KB).

### Arquivos
**Novos:**
- `src/hooks/useMenuBanners.ts`
- `src/components/menu/PromoBannerCarousel.tsx`
- `src/components/admin/MenuBannersTab.tsx`
- `src/components/admin/MenuBannerDialog.tsx`
- Migration: `create_menu_banners_table` (tabela + RLS + trigger limite 5)

**Modificados:**
- `src/pages/PublicMenu.tsx` — inserir `<PromoBannerCarousel />` após o toggle delivery/pickup.
- `src/pages/admin/Restaurant.tsx` — adicionar nova aba "Banners".
- `package.json` — `embla-carousel-autoplay`.

