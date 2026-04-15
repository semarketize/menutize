

# CRM Completo para Restaurantes

## Visao Geral

Um modulo de CRM integrado ao painel admin que transforma os dados de pedidos existentes em uma base de clientes acionavel. O sistema agrupa pedidos por telefone do cliente para construir perfis automaticos, permitindo segmentacao, campanhas de reativacao via WhatsApp, envio de cupons direcionados e analise de comportamento de compra.

## Fonte de Dados

Os dados ja existem na tabela `orders` (customer_name, customer_phone, items, total_amount, created_at, order_type, status). O CRM sera construido como uma **view materializada** sobre pedidos, sem necessidade de cadastro manual de clientes.

## Nova Tabela: `customer_campaigns`

Registro de campanhas/acoes enviadas para clientes:
- `id`, `restaurant_id`, `name`, `type` (reactivation, loyalty_reward, welcome_back, custom), `message_template`, `coupon_id` (opcional, referencia cupom existente), `target_segment` (jsonb com filtros usados), `sent_count`, `status` (draft, sent), `created_at`

## Nova Tabela: `customer_campaign_logs`

Log de cada envio individual:
- `id`, `campaign_id`, `customer_phone`, `customer_name`, `sent_at`, `coupon_code` (se aplicavel)

## Nova Pagina: `/admin/crm`

### Aba 1 — Base de Clientes

Lista agregada de clientes (agrupados por telefone) com colunas:
- Nome, Telefone, Total de pedidos, Valor total gasto, Ticket medio, Ultimo pedido, Frequencia, Status (Ativo / Inativo / Novo)

**Regras de status:**
- Novo: apenas 1 pedido
- Ativo: ultimo pedido nos ultimos 30 dias
- Inativo: ultimo pedido ha mais de 30 dias

**Filtros:** por status, periodo, faixa de gasto, tipo de pedido
**Acoes:** Ver perfil detalhado, Enviar cupom via WhatsApp, Adicionar a campanha

### Aba 2 — Perfil do Cliente (panel lateral ou dialog)

Ao clicar em um cliente:
- Historico completo de pedidos (lista com data, itens, valor, status)
- Produtos mais comprados (ranking)
- Grafico de frequencia de compra (timeline)
- Dados de fidelidade (se loyalty habilitado)
- Avaliacoes feitas
- Botao "Enviar Cupom" (gera cupom automatico e abre link WhatsApp)
- Botao "Enviar Mensagem" (abre WhatsApp com template)

### Aba 3 — Segmentos e Campanhas

**Segmentos pre-definidos:**
- Clientes inativos (sem compra ha 30+ dias)
- Clientes VIP (top 10% por gasto)
- Novos clientes (1 pedido apenas)
- Clientes frequentes (5+ pedidos)
- Aniversariantes do mes (se disponivel)

**Criar campanha:**
1. Selecionar segmento ou filtro personalizado
2. Escolher acao: enviar cupom existente, criar cupom novo, ou mensagem livre
3. Gerar links WhatsApp individuais com mensagem pre-formatada
4. Registrar no log de campanhas

### Aba 4 — Insights e Metricas

KPIs do CRM:
- Total de clientes unicos
- Taxa de retorno (% que comprou mais de 1 vez)
- Clientes ativos vs inativos (donut chart)
- Ticket medio por segmento
- Evolucao da base de clientes ao longo do tempo (area chart)
- Top 10 clientes por valor gasto

## Integracoes com Sistema Existente

1. **Cupons** — Criar cupom direcionado a partir do CRM (reutiliza tabela `coupons` existente)
2. **Fidelidade** — Mostrar progresso de fidelidade no perfil do cliente (dados de `loyalty_progress`)
3. **Avaliacoes** — Cruzar com tabela `reviews` para mostrar avaliacoes do cliente
4. **WhatsApp** — Gerar deep links `wa.me/{phone}?text={encoded_message}` para comunicacao direta
5. **Dashboard** — Adicionar card "Clientes Ativos" e "Taxa de Retorno" ao dashboard principal
6. **Pedidos** — Link do pedido para o perfil do cliente no CRM

## Arquivos a Criar/Modificar

1. **Migration SQL** — 2 tabelas novas (customer_campaigns, customer_campaign_logs) + RLS
2. **`src/pages/admin/CRM.tsx`** — Pagina principal com 4 abas
3. **`src/hooks/useCRM.ts`** — Hook com queries de agregacao de clientes e segmentos
4. **`src/components/admin/CustomerProfile.tsx`** — Painel lateral de perfil do cliente
5. **`src/components/admin/CampaignDialog.tsx`** — Criar/enviar campanha
6. **`src/components/admin/CRMInsights.tsx`** — Dashboard de metricas do CRM
7. **`src/App.tsx`** — Nova rota `/admin/crm`
8. **`src/components/AdminSidebar.tsx`** — Novo item "Clientes" no grupo Negocio
9. **`src/pages/admin/Dashboard.tsx`** — Cards de clientes ativos e taxa de retorno

## Detalhes Tecnicos

- Clientes sao agregados via query SQL agrupando orders por `customer_phone` (NOT NULL)
- Toda a logica de segmentacao roda client-side sobre os dados agregados (nao precisa de tabela de clientes)
- Campanhas de WhatsApp usam `window.open(wa.me/...)` — sem integracao de API (gratuito, sem custo)
- Cupons direcionados reutilizam a infraestrutura existente de `coupons` + `validate_coupon`
- Empty states com guia explicativo seguindo o padrao do CMV

