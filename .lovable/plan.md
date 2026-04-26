## Objetivo

Criar um **"Modo Cozinha / Painel de Retirada"** — uma visualização limpa, otimizada para TV/tablet, que o restaurante possa deixar fixa na cozinha e/ou no balcão de retirada, **sem expor dados sensíveis** (valores, cliente completo, endereço, pagamento) e com **dois modos de operação**: somente visualização (para a TV pública) e gestão (dentro do admin).

Nada do cardápio público é alterado.

---

## 1. Nova rota pública: `/kitchen/:slug`

Página standalone (fora do `AdminLayout`), pensada para ficar 24/7 numa TV.

**Acesso:**
- Aberta **sem login**, mas exige `?code=XXXX` que bate com `restaurants.kitchen_access_code`.
- Se `kitchen_access_enabled = false` ou código inválido → tela de bloqueio com instrução "Ative o Modo Cozinha em Configurações".
- Espelha o padrão já usado pelo `/waiter/:id`, inclusive revogação por troca de código.

**Layout (grid de cards / "bilhetes"), tela cheia, fundo escuro:**
- Header preto compacto: nome do restaurante, relógio grande, contador de pedidos ativos, indicador de Realtime.
- Área principal dividida em **duas zonas lado a lado**:
  - **Esquerda — "Em preparo"** (cozinha): cards dos pedidos com `status ∈ {pending, confirmed, preparing}`. Mostra: nº do pedido (XL), tipo (Mesa 4 / Delivery / Retirada / Balcão), itens com quantidade em destaque, opções/adicionais agrupados, observações em amarelo, agendamento se houver, cronômetro com cor (verde <10min, amarelo 10–20, vermelho >20 ou >30 preparando — pulsa).
  - **Direita — "Pronto para retirada"** (expedição/cliente): cards grandes só com **nº do pedido + primeiro nome do cliente + tipo**. Status `ready`. Cards somem quando avançam para `out_for_delivery` / `delivered` / `picked_up`.
- Sem botões, sem preços, sem endereço, sem telefone, sem total. **100% read-only.**
- Som opcional (toggle no header) ao chegar pedido novo e ao mover para `ready`.
- Auto-fullscreen via botão (mesma lógica do KDS atual).

**Dados:**
- Mesma seleção do KDS atual (`status IN ('pending','confirmed','preparing','ready')`), mas via **Edge Function pública** `kitchen-orders` que recebe `slug + code`, valida no servidor e retorna apenas: `id, order_number, status, order_type, table_number, customer_name, items, notes, scheduled_date, scheduled_time, created_at`. Nada de `total_amount`, `customer_phone`, `delivery_address`, `payment_*`.
- Como a página é pública (sem JWT), Realtime direto não dá. Solução: **polling leve a cada 8s** + revalidação imediata em `visibilitychange`/`focus`. Simples, robusto, suficiente.

---

## 2. Aba dentro do admin: "Modo Cozinha" (gestão)

Nova aba dentro do hub `/admin/pedidos` (ao lado de Lista, Cozinha (KDS), Entregadores, Garçom).

- Renderiza o **mesmo componente visual** do `/kitchen/:slug` (read-only), porém com camada extra: cada card "Em preparo" ganha botão grande **"Pronto"** e cada card "Pronto para retirada" ganha **"Entregue/Retirado"**. Avança status com 1 toque.
- Usa Realtime direto (logado), não precisa do polling.
- Botão "Abrir em nova aba" → leva à URL pública com o code embutido (link copiável também).

> O KDS Kanban atual (`/admin/pedidos?tab=kds`, 4 colunas com avançar status) **fica como está**. O Modo Cozinha é uma visão complementar voltada à TV.

---

## 3. Configuração em "Configurações do Restaurante"

Nova seção em `src/pages/admin/Restaurant.tsx`, espelhando a UI do bloco "Modo Garçom":

- Toggle **"Modo Cozinha ativo"** (`kitchen_access_enabled`).
- Campo de código de 4–6 dígitos (`kitchen_access_code`) com botão "Gerar código" e "Copiar".
- Link pronto: `https://<dominio>/kitchen/<slug>?code=XXXX` com **Copiar** e **Abrir**.
- Texto curto: "Use esse link na TV da cozinha. Trocar o código revoga o acesso anterior."

---

## 4. Banco de dados

```sql
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS kitchen_access_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kitchen_access_code text;
```

Sem alteração de RLS em `orders` — o acesso público à cozinha passa **exclusivamente** pela Edge Function (Service Role + validação do par slug+code), nunca direto pelo cliente. Padrão idêntico ao já usado em `verify-waiter-code` / `search-orders-by-phone`.

---

## 5. Edge Function: `kitchen-orders`

- Pública (sem JWT, registrada em `supabase/config.toml`).
- Input: `{ slug, code }`.
- Valida: `restaurants.slug = slug AND kitchen_access_enabled = true AND kitchen_access_code = code`.
- Retorna pedidos ativos só com **campos seguros** listados acima.
- CORS aberto. Sem cache. Resposta enxuta para suportar polling de 8s.

---

## 6. Sidebar e navegação

- O hub `/admin/pedidos` ganha a aba **"Modo Cozinha"** (ícone `Tv`/`MonitorPlay`).
- Nada muda no Sidebar — segue a organização aprovada.
- Ordem das abas: Lista | Cozinha (KDS) | **Modo Cozinha** | Entregadores | Garçom.

---

## 7. Arquivos envolvidos

**Novos:**
- `src/pages/Kitchen.tsx` — rota pública `/kitchen/:slug`.
- `src/components/kitchen/KitchenBoard.tsx` — visual compartilhado, prop `mode: 'public' | 'admin'`.
- `src/components/kitchen/KitchenOrderCard.tsx` — card individual.
- `src/pages/admin/KitchenView.tsx` — wrapper da aba no hub Pedidos.
- `supabase/functions/kitchen-orders/index.ts` — Edge Function pública.
- Migration adicionando as duas colunas em `restaurants`.

**Editados:**
- `src/App.tsx` — adicionar rota pública `/kitchen/:slug` fora do `AdminLayout`.
- `src/pages/admin/Pedidos.tsx` — incluir aba "Modo Cozinha".
- `src/pages/admin/Restaurant.tsx` — bloco de configuração (toggle + código + link copiável).
- `supabase/config.toml` — registrar `kitchen-orders` com `verify_jwt = false`.

**NÃO mexer:**
- Nada do cardápio público (`PublicMenu`, `MenuLayout`, `src/components/menu/*`).
- KDS atual (`src/pages/admin/KDS.tsx`) permanece intacto.

---

## 8. Fora de escopo (decidido)

- Marcação item-a-item (checkbox por item) — fica para v2 se a cozinha pedir.
- Push notifications no celular — já cobertas pelo `WhatsAppNotificationContext` global.
- Multi-estação (quente/fria/bar) — evolução futura (filtro por categoria de produto).