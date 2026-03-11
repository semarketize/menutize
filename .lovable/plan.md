## Plano de Implementacao Completo - Menutize para Comercializacao

Analise do estado atual e lacunas identificadas, organizadas por prioridade.

---

### FASE 1 - Seguranca e Estabilidade (Critico)

**1.1 Isolamento Multi-tenant nas RLS**
As policies de `categories`, `products` e `orders` permitem que qualquer admin acesse dados de TODOS os restaurantes. Precisa filtrar por `restaurant_id` vinculado ao `owner_id`.

- Migracoes SQL: Recriar policies de categories, products e orders para admins, adicionando filtro `restaurant_id IN (SELECT id FROM restaurants WHERE owner_id = auth.uid())`
- Criar funcao `security definer` para evitar recursao RLS (ex: `get_user_restaurant_ids(uuid) returns setof uuid`)

**1.2 Controle de estoque real**
O campo `stock_quantity` existe mas nunca e decrementado ao confirmar pedido.

- Criar trigger SQL `on INSERT on orders` que decrementa `stock_quantity` dos produtos do pedido (parseando o campo `items` JSONB)
- No cardapio publico, ja existe logica de `outOfStock` no `ProductCard` -- so precisa garantir que o estoque e atualizado

---

### FASE 2 - Notificacoes em Tempo Real

**2.1 Notificacao de novos pedidos no Admin**
Atualmente usa `refetchInterval: 10000` (polling a cada 10s).

- Habilitar realtime na tabela `orders` via migracao (`ALTER PUBLICATION supabase_realtime ADD TABLE public.orders`)
- Em `Orders.tsx`, substituir polling por `supabase.channel` escutando `postgres_changes` com filtro `restaurant_id`
- Adicionar som de notificacao (audio HTML5) e badge animado no sidebar quando ha pedidos pendentes
- Criar componente `OrderNotificationProvider` no `AdminLayout` para gerenciar estado global de notificacoes
  &nbsp;

---

### FASE 3 - Horarios de Funcionamento

**3.1 UI de configuracao**
A coluna `working_hours` (JSONB) ja existe na tabela `restaurants`.

- Adicionar nova aba "Horarios" no `Restaurant.tsx` com grade de dias da semana (seg-dom)
- Cada dia: toggle aberto/fechado + horario de abertura + horario de fechamento
- Suportar multiplos turnos por dia (ex: almoco 11-14, jantar 18-23)
- Salvar como JSON: `[{day: 0, open: "11:00", close: "14:00"}, {day: 0, open: "18:00", close: "23:00"}]`

**3.2 Logica no cardapio publico**

- Em `PublicMenu.tsx`, calcular se o restaurante esta aberto com base no `working_hours` + timezone
- Se fechado, mostrar aviso (ja existe para `manually_closed`) e desabilitar adicao ao carrinho
- Mostrar "Abre as XX:XX" no badge

---

### FASE 4 - QR Code e Mesas

**4.1 Geracao de QR Codes**

- Criar pagina `src/pages/admin/Tables.tsx` com lista de mesas
- Gerar QR Code via biblioteca (ex: `qrcode` ou canvas API) apontando para `/menu/{restaurantId}/mesa?mesa={n}`
- Botao para download individual (PNG) e download em lote (PDF com todos os QR codes)
- Adicionar rota `/admin/tables` e item no sidebar

**4.2 Rota de mesa com numero pre-preenchido**

- Em `MenuLayout.tsx`, ler `?mesa=N` da URL e passar para o `CartProvider` como `tableNumber`
- No checkout de mesa, pre-preencher o campo "numero da mesa"

---

### FASE 5 - Melhorias de UX e Operacao

**5.1 Impressao termica (80mm)**

- Melhorar `handlePrint` em `Orders.tsx` com layout formatado para 80mm
- Adicionar CSS de impressao otimizado (`@media print`)
- Incluir logo do restaurante, dados fiscais, QR code do pedido

**5.2 Zonas de entrega e taxas**
A coluna `delivery_zones` (JSONB) ja existe.

- Criar UI no `Restaurant.tsx` aba "Local" para gerenciar zonas: bairro/CEP + taxa de entrega
- No checkout, calcular taxa automaticamente baseado no CEP/bairro informado
- Atualizar `delivery_fee` no pedido antes de salvar

**5.3 Exportacao de relatorios**

- Botao "Exportar" na pagina de pedidos (CSV)
- No dashboard, adicionar filtro de periodo (hoje/semana/mes/customizado)
- Gerar PDF de relatorio de vendas via edge function

---

### FASE 6 - Experiencia do Cliente Final

**6.2 Historico de pedidos do cliente**

- Salvar `customer_phone` em localStorage apos primeiro pedido
- Tela "Meus Pedidos" acessivel pelo cardapio publico, filtrando por telefone
- Funcionalidade "Repetir pedido"

**6.3 Avaliacoes / feedback**

- Tabela `reviews` (order_id, rating 1-5, comment, created_at)
- Apos status `delivered`, mostrar prompt de avaliacao na tela de tracking
- Exibir media de avaliacoes no cardapio publico

---

### FASE 7 - Painel Super Admin Completo

**7.1 Metricas avancadas**

- Graficos de crescimento: novos restaurantes/mes, pedidos/dia por restaurante
- Ranking de restaurantes por faturamento
- Taxa de cancelamento por restaurante

**7.2 Gestao de planos/assinaturas**

- Tabela `plans` (name, price, max_products, max_orders_month)
- Tabela `subscriptions` (restaurant_id, plan_id, status, expires_at)
- Logica de limites: bloquear criacao de produtos se exceder plano
- Tela no super admin para gerenciar planos e assinaturas

---

### Resumo de prioridade


| Fase | Descricao                        | Impacto                                            |
| ---- | -------------------------------- | -------------------------------------------------- |
| 1    | Seguranca multi-tenant + estoque | Critico - sem isso, dados vazam entre restaurantes |
| 2    | Notificacoes realtime            | Alto - restaurante perde pedidos sem alerta        |
| 3    | Horarios de funcionamento        | Alto - clientes pedem fora do horario              |
| 4    | QR Code mesas                    | Medio-alto - essencial para dine-in                |
| 5    | Impressao, zonas, relatorios     | Medio - operacional                                |
| 6    | PWA, historico, avaliacoes       | Medio - retencao de clientes                       |
| 7    | Planos e assinaturas             | Medio - monetizacao da plataforma                  |


### Estimativa de arquivos

- ~8 migracoes SQL
- ~6 paginas novas
- ~4 componentes novos
- ~3 edge functions
- ~15 arquivos editados

Recomendo implementar na ordem das fases. Posso comecar pela Fase 1 (seguranca multi-tenant + estoque).