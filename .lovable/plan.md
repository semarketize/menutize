

## Objetivo
Transformar `/admin/drivers` de lista CRUD básica em painel de gestão com métricas por entregador + histórico clicável de entregas.

## Diagnóstico atual
Hoje a página só tem: nome, telefone, veículo, status, editar. Zero visibilidade de performance. Dados de entregas existem em `orders` (campo `driver_id` + `delivery_fee` + `total_amount` + `status` + `created_at`) — só falta agregar e mostrar.

## O que muda

### 1. Cards de resumo por entregador (na listagem)
Cada linha da tabela ganha colunas com métricas agregadas (período padrão: últimos 30 dias):
- **Entregas concluídas** (orders com `status='delivered'` + `driver_id=X`)
- **Em andamento** (status `out_for_delivery`)
- **Total entregue** (soma `delivery_fee` das entregas concluídas — é o que o entregador "ganhou")
- **Ticket médio** dos pedidos entregues por ele

Layout: troca tabela atual por **cards** (grid responsivo `md:grid-cols-2 lg:grid-cols-3`), mais visual e mostra mais info sem aperto. Cada card tem:
- Header: avatar com inicial + nome + badge ativo/inativo
- Linha: telefone clicável (WhatsApp) + tipo veículo
- Grid 2x2 de métricas (Entregas / Em rota / Ganho / Ticket médio)
- Footer: botões "Ver histórico" + "Editar" + toggle ativo

### 2. Filtro de período global
Acima dos cards: select com **Hoje / 7 dias / 30 dias / Este mês / Tudo** + date range picker custom. Recalcula métricas de todos.

### 3. Drawer/Sheet de histórico ao clicar no entregador
`Sheet` lateral (lg:max-w-2xl) abre com:
- **Header:** nome + foto/inicial + total geral de entregas + ganho total (sem filtro de período — vida toda)
- **KPIs cards (4):** Entregas totais / Ganho total / Tempo médio entrega / Avaliação média (média dos `reviews.rating` dos pedidos dele)
- **Gráfico mini:** entregas por dia nos últimos 30 dias (recharts BarChart simples — já temos a lib)
- **Filtros internos:** período (mesmo padrão) + status (entregues / canceladas / em rota)
- **Lista de entregas** (Table compacta scroll vertical):
  - Pedido #N° | Cliente | Bairro | Valor | Taxa entrega | Hora | Status (badge)
  - Cada linha clicável → abre `/admin/orders` filtrado naquele pedido (ou modal de detalhe inline)
- **Export CSV** do histórico filtrado (botão no header do sheet, reaproveitar `export-orders.ts`)

### 4. Métricas extras (header da página)
Antes do grid de cards, 3 KPIs gerais:
- Total entregas no período
- Ganho total pago (soma de delivery_fee)
- Entregador mais ativo (nome + nº entregas)

## Arquivos a modificar / criar

| Arquivo | Ação |
|---|---|
| `src/pages/admin/Drivers.tsx` | Refatorar: trocar Table por Cards + adicionar filtro período + KPIs gerais + abrir DriverDetailSheet ao clicar |
| `src/components/admin/DriverDetailSheet.tsx` | **NOVO** — Sheet com histórico completo, KPIs, gráfico, filtros, export |
| `src/hooks/useDriverStats.ts` | **NOVO** — hook que retorna métricas agregadas por entregador (recebe period: 'today'/'7d'/'30d'/'month'/'all') |
| `src/hooks/useDriverOrders.ts` | **NOVO** — hook que busca lista detalhada de pedidos de um entregador específico (com filtros) |

## Lógica das queries (sem schema novo)

Tudo resolvido com `orders` existente:

```ts
// Stats agregadas: 1 query só, agrupa client-side
supabase.from('orders')
  .select('id, driver_id, status, delivery_fee, total_amount, created_at')
  .eq('restaurant_id', restaurantId)
  .not('driver_id', 'is', null)
  .gte('created_at', periodStart)
```

Agrega em memória por `driver_id` → calcula contagens/somas/médias. Sem mexer no DB.

Para avaliação média: join client-side com `reviews` filtrando `order_id IN (ids do entregador)`.

## O que NÃO muda
- Schema do banco (zero migration).
- Fluxo de atribuição de entregador no Orders.tsx.
- RLS, edge functions, qualquer outra página.
- `HelmetIcon`, sidebar, rotas.

## Fora do escopo (sugestões pra depois, se você quiser)
- Pagamento/comissão configurável por entregador (hoje "ganho" = soma `delivery_fee`, pode não ser o que ele realmente recebe).
- Geolocalização em tempo real.
- App separado pro entregador.

## Após implementar — testes
1. `/admin/drivers` mostra cards com métricas dos últimos 30 dias.
2. Trocar filtro pra "Hoje" → métricas atualizam.
3. Clicar num entregador → Sheet abre com histórico completo, KPIs, gráfico e lista de pedidos.
4. Filtrar status "Em rota" no Sheet → mostra só `out_for_delivery`.
5. Exportar CSV do histórico → arquivo baixa com colunas corretas.
6. Entregador sem pedidos → cards mostram "0" e Sheet mostra empty state.
7. Mobile: cards empilham, Sheet vira fullscreen.

