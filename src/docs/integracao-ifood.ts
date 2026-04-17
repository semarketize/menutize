export const INTEGRACAO_IFOOD_DOC = `# Integração com iFood — Sincronização de Cardápio e Pedidos

> **Status:** Planejamento — aguardando homologação como integrador parceiro do iFood antes de qualquer linha de código produtiva.
> **Impacto:** Alto. Abre novo canal de pedidos para todos os clientes da plataforma.
> **Pré-requisito:** Cadastro como **Integrador iFood** via [developer.ifood.com.br](https://developer.ifood.com.br) e aprovação no programa de homologação (~30-60 dias).

---

## 1. Contexto

Hoje, restaurantes que vendem no iFood **operam dois sistemas em paralelo**:
- iFood Gestor de Pedidos (cardápio e recepção de pedidos do iFood)
- Marketize (cardápio próprio + delivery direto + PDV + KDS + relatórios)

Isso causa:
- **Cardápio duplicado** — toda alteração de preço/foto/disponibilidade precisa ser feita 2x.
- **Estoque dessincronizado** — produto esgota no PDV mas continua vendendo no iFood.
- **KDS fragmentado** — pedido do iFood imprime em outro lugar, cozinha precisa olhar 2 telas.
- **Relatórios separados** — faturamento total exige somar manualmente as 2 plataformas.
- **Operadores sobrecarregados** — durante horário de pico, alternar entre sistemas atrasa entrega.

A integração resolve **unificando o iFood como mais um canal dentro do Marketize**, sem o cliente final perceber diferença.

---

## 2. O que a API do iFood permite (v2.0+)

O iFood oferece uma **REST API + Eventos via Polling/Webhook** para integradores parceiros.

### Módulos disponíveis

| Módulo | O que permite | Crítico? |
|---|---|---|
| **Merchant** | Listar lojas, abrir/fechar, consultar status | Sim |
| **Catalog** | CRUD de cardápio (categorias, produtos, opções, complementos, imagens) | Sim |
| **Order** | Receber novos pedidos, atualizar status (CFM, DSP, CON, RTP, CAN) | Sim |
| **Events** | Polling a cada 30s buscando eventos pendentes | Sim |
| **Picking** | Confirmar separação de itens (e-commerce) | Não |
| **Logistics** | Acompanhar entregador iFood | Opcional |
| **Financial** | Conciliação de repasses | Opcional |
| **Review** | Ler avaliações dos clientes | Opcional |
| **Promotion** | Criar promoções e cupons | Opcional |
| **Shipping** | Gerenciar entregas próprias | Opcional |

### Limites técnicos importantes

- **Polling de eventos:** mínimo 30s entre chamadas (rate limit forte).
- **Acknowledgment obrigatório:** todo evento precisa ser confirmado em até 30s ou volta na próxima chamada.
- **Cardápio:** sincronização **assíncrona** — pode levar até 5 minutos pra refletir no app.
- **Imagens:** upload via URL pública (não aceita upload direto de arquivo).
- **Token OAuth:** expira a cada 6 horas — refresh obrigatório.

---

## 3. Requisitos para virar integrador

Antes de codar qualquer coisa:

1. **Cadastro como integrador** em developer.ifood.com.br (CNPJ obrigatório).
2. **Documentação técnica** detalhando: arquitetura, fluxo de pedidos, telas, política de privacidade.
3. **Ambiente sandbox** liberado pelo iFood (~5 dias úteis após cadastro).
4. **Homologação:** rodar checklist de ~80 cenários de teste (pedido, cancelamento, edição, fora do horário, etc.) e ter cada um aprovado por equipe iFood.
5. **Termo de parceria** assinado.
6. **Selo "Integrador Oficial"** liberado para uso no marketing.

**Tempo total estimado: 30 a 60 dias** entre cadastro e produção.

---

## 4. Arquitetura proposta

\\\`\\\`\\\`
┌────────────────────────────────────────────────────┐
│                    iFood Cloud                     │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐         │
│  │ Merchant │  │ Catalog  │  │  Order   │         │
│  └─────┬────┘  └─────┬────┘  └─────┬────┘         │
└────────┼─────────────┼─────────────┼───────────────┘
         │             │             │
         ▼             ▼             ▼ (polling 30s)
┌────────────────────────────────────────────────────┐
│         Edge Functions (Lovable Cloud)             │
│  ┌────────────────┐  ┌──────────────────────┐     │
│  │ ifood-sync-    │  │ ifood-poll-events    │     │
│  │ catalog        │  │ (cron a cada 30s)    │     │
│  └────────────────┘  └──────────────────────┘     │
│  ┌────────────────┐  ┌──────────────────────┐     │
│  │ ifood-update-  │  │ ifood-oauth-refresh  │     │
│  │ order-status   │  │ (cron a cada 5h)     │     │
│  └────────────────┘  └──────────────────────┘     │
└────────────────────────────────────────────────────┘
                       │
                       ▼
┌────────────────────────────────────────────────────┐
│              PostgreSQL (Supabase)                 │
│  • restaurants (+ ifood_merchant_id, tokens)      │
│  • products (+ ifood_item_id)                     │
│  • categories (+ ifood_category_id)               │
│  • orders (channel='ifood' + ifood_order_id)      │
│  • ifood_events_log (auditoria)                   │
│  • ifood_sync_queue (fila de sync de cardápio)    │
└────────────────────────────────────────────────────┘
\\\`\\\`\\\`

---

## 5. Mudanças no banco de dados

### 5.1 Novas colunas em tabelas existentes

\\\`\\\`\\\`sql
-- Vincular restaurante à loja iFood
ALTER TABLE public.restaurants
  ADD COLUMN ifood_merchant_id text,
  ADD COLUMN ifood_access_token_encrypted text,
  ADD COLUMN ifood_refresh_token_encrypted text,
  ADD COLUMN ifood_token_expires_at timestamptz,
  ADD COLUMN ifood_sync_enabled boolean DEFAULT false,
  ADD COLUMN ifood_last_sync_at timestamptz,
  ADD COLUMN ifood_status text DEFAULT 'disconnected';
  -- 'disconnected' | 'connecting' | 'connected' | 'error'

-- Vincular produtos/categorias aos itens iFood
ALTER TABLE public.products
  ADD COLUMN ifood_item_id text,
  ADD COLUMN ifood_last_sync_at timestamptz,
  ADD COLUMN ifood_sync_status text DEFAULT 'pending';
  -- 'pending' | 'synced' | 'error'

ALTER TABLE public.categories
  ADD COLUMN ifood_category_id text;

-- Identificar canal de origem do pedido
ALTER TABLE public.orders
  ADD COLUMN channel text DEFAULT 'direct',
  -- 'direct' | 'ifood' | 'rappi' | etc.
  ADD COLUMN ifood_order_id text UNIQUE,
  ADD COLUMN ifood_display_id text,
  ADD COLUMN external_metadata jsonb DEFAULT '{}'::jsonb;

CREATE INDEX idx_orders_channel ON orders(restaurant_id, channel);
CREATE INDEX idx_orders_ifood_order_id ON orders(ifood_order_id) WHERE ifood_order_id IS NOT NULL;
\\\`\\\`\\\`

### 5.2 Novas tabelas

\\\`\\\`\\\`sql
-- Log de eventos recebidos do iFood (auditoria + retry)
CREATE TABLE public.ifood_events_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES restaurants(id),
  ifood_event_id text UNIQUE NOT NULL,
  ifood_order_id text,
  event_type text NOT NULL, -- PLC, CFM, RPR, CAN, DSP, CON, RTP
  payload jsonb NOT NULL,
  processed boolean DEFAULT false,
  processed_at timestamptz,
  acknowledged_at timestamptz,
  error_message text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_ifood_events_processed ON ifood_events_log(processed, created_at)
  WHERE processed = false;

-- Fila de sincronização de cardápio (debounce de alterações)
CREATE TABLE public.ifood_sync_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid REFERENCES restaurants(id) NOT NULL,
  entity_type text NOT NULL, -- 'product' | 'category' | 'full_catalog'
  entity_id uuid,
  action text NOT NULL, -- 'create' | 'update' | 'delete'
  payload jsonb,
  status text DEFAULT 'pending', -- 'pending' | 'processing' | 'done' | 'error'
  attempts integer DEFAULT 0,
  last_error text,
  scheduled_for timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX idx_ifood_sync_queue_pending
  ON ifood_sync_queue(scheduled_for, status)
  WHERE status = 'pending';
\\\`\\\`\\\`

### 5.3 Triggers para sincronização automática

\\\`\\\`\\\`sql
-- Quando produto/categoria é alterado, enfileira sync com iFood
CREATE OR REPLACE FUNCTION public.queue_ifood_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM restaurants
    WHERE id = NEW.restaurant_id
      AND ifood_sync_enabled = true
  ) THEN
    INSERT INTO ifood_sync_queue (restaurant_id, entity_type, entity_id, action, payload)
    VALUES (
      NEW.restaurant_id,
      TG_TABLE_NAME::text,
      NEW.id,
      CASE WHEN TG_OP = 'INSERT' THEN 'create' ELSE 'update' END,
      to_jsonb(NEW)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_products_ifood_sync
  AFTER INSERT OR UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION queue_ifood_sync();
\\\`\\\`\\\`

---

## 6. Edge Functions necessárias

### 6.1 \`ifood-oauth-callback\`
Recebe o code OAuth após o dono autorizar a integração no iFood. Troca por access/refresh tokens e salva criptografado.

### 6.2 \`ifood-oauth-refresh\` (cron a cada 5h)
Atualiza access tokens prestes a expirar para todos os restaurantes com integração ativa.

### 6.3 \`ifood-poll-events\` (cron a cada 30s)
- Para cada restaurante com \`ifood_sync_enabled = true\`:
  - Chama \`GET /events/v1.0/events:polling\`
  - Para cada evento: insere em \`ifood_events_log\` e processa conforme tipo:
    - **PLC** (Placed): cria pedido na tabela \`orders\` com \`channel='ifood'\`, status \`pending\`
    - **CFM** (Confirmed): atualiza para \`confirmed\`
    - **RPR** (Ready for Pickup): atualiza para \`ready\`
    - **DSP** (Dispatched): atualiza para \`out_for_delivery\`
    - **CON** (Concluded): atualiza para \`delivered\`
    - **CAN** (Cancelled): atualiza para \`cancelled\` + log de motivo
  - Acknowledge cada evento com \`POST /events/v1.0/events/acknowledgment\`

### 6.4 \`ifood-update-order-status\`
Quando o admin/KDS atualiza status de pedido com \`channel='ifood'\`, chama API correspondente:
- \`/orders/{id}/confirm\`
- \`/orders/{id}/dispatch\`
- \`/orders/{id}/cancellation\` (com motivo)

### 6.5 \`ifood-sync-catalog-worker\` (cron a cada 1min)
- Lê fila \`ifood_sync_queue\` com \`status='pending'\` e \`scheduled_for <= now()\`
- Para cada item: monta payload no formato iFood, chama API correspondente, atualiza status
- Retry exponencial em caso de erro (3 tentativas)
- Sync completo ("publicar cardápio") agrupa todas alterações pendentes em 1 único PATCH

### 6.6 \`ifood-sync-catalog-full\`
Endpoint manual para "Publicar cardápio completo no iFood" — usado no primeiro setup ou após erros.

---

## 7. Mudanças na interface admin

### 7.1 Nova rota: \`/admin/integracoes/ifood\`

#### Estado: Desconectado
- Card explicativo + botão **"Conectar com iFood"**
- Ao clicar: redireciona pro OAuth do iFood (\`https://merchant-api.ifood.com.br/authentication/v1.0/oauth/userCode\`)

#### Estado: Conectado
- Status da loja: Aberta/Fechada (do iFood) + botão pra sincronizar
- Última sincronização de cardápio: timestamp + botão "Publicar cardápio agora"
- Tabela de produtos: status individual de sync (✅ Sincronizado / ⏳ Pendente / ❌ Erro)
- Configurações:
  - Toggle "Importar pedidos do iFood automaticamente"
  - Toggle "Sincronizar alterações de cardápio em tempo real"
  - Mapeamento de categorias (caso iFood exija categorias específicas)
- Botão "Desconectar" (com confirmação dupla)

#### Estado: Erro
- Banner vermelho com último erro (token expirado, loja desativada, etc.)
- Botão "Reconectar"

### 7.2 Indicador visual em listagens

- **Pedidos** (\`/admin/pedidos\`): badge "iFood" 🟥 ao lado do nº do pedido + nome do cliente como vem do iFood
- **KDS** (\`/admin/kds\`): card com borda vermelha para pedidos iFood
- **Produtos** (\`/admin/produtos\`): coluna "Sync iFood" com ícone de status
- **Relatórios** (\`/admin/relatorios\`): filtro por canal (Direto / iFood / Todos)

### 7.3 Configurações de produto

Adicionar seção "iFood" no \`ProductDialog\`:
- Status de sync atual
- Override de preço para iFood (caso queira preço diferente)
- Override de descrição (iFood tem limite de caracteres)
- Toggle "Vender este produto no iFood"
- Última imagem enviada ao iFood + botão "Reenviar"

---

## 8. Impacto em funcionalidades existentes

| Funcionalidade | Impacto | Ação |
|---|---|---|
| **Pedidos / KDS** | Pedidos iFood aparecem misturados com diretos. | Adicionar badge de canal, filtros, cor diferenciada. |
| **Estoque (CMV)** | Estoque decrementa igual para qualquer canal. | Trigger atual já cobre — apenas confirmar. |
| **Relatórios** | Precisa segmentar por canal. | Novo filtro + métricas comparativas. |
| **Cupons / Promoções** | iFood tem promoções próprias. Não dá pra usar nossos cupons em pedidos iFood. | Bloquear cupom Marketize em \`channel='ifood'\` no checkout. |
| **Fidelidade** | Cliente do iFood acumula pontos? | **Decisão estratégica:** recomendado **NÃO** (anonimização do iFood) ou só com telefone confirmado. |
| **Pagamentos** | iFood já processa pagamento — nunca chega como "a pagar" no nosso sistema. | Marcar pedido como \`paid\` automaticamente ao receber. |
| **Notificações WhatsApp** | iFood comunica direto com o cliente — duplicaria mensagens. | **Desligar** notificações automáticas para \`channel='ifood'\`. |
| **Avaliações (Reviews)** | iFood tem sistema próprio de reviews. | Importar via API \`/reviews\` para histórico unificado (opcional). |
| **Cardápio público (\`/menu/:slug\`)** | Sem impacto. iFood é canal paralelo. | Nenhuma mudança. |
| **PDV (balcão)** | Sem impacto. PDV é venda local. | Nenhuma mudança. |
| **CRM** | Telefones do iFood vêm anonimizados (proxy iFood). | Não somar como cliente real até ter \`customer_phone\` válido. |

---

## 9. Modelo de cobrança

A integração iFood agrega **valor altíssimo** ao cliente — ele economiza horas/dia de operação manual. Possibilidades:

| Modelo | Prós | Contras |
|---|---|---|
| **Add-on pago (R$ 79-149/mês)** | Receita recorrente direta | Reduz adoção (~30% dos clientes habilita) |
| **Incluso no plano Pro** | Aumenta MRR via upgrade | Pressão para baixar preço do Pro |
| **% sobre pedidos iFood (1-2%)** | Escala com sucesso do cliente | Difícil de rastrear/cobrar |
| **Grátis (todos os planos)** | Diferencial competitivo enorme | Custo operacional sem retorno direto |

**Recomendação:** **Incluso no plano Pro+** (R$ 149/mês), com promoção de 30 dias grátis no plano Starter. Justifica upgrade e cria diferencial frente a concorrentes.

---

## 10. Roadmap em 5 fases

### Fase 0 — Homologação (30-60 dias)
- [ ] Cadastro como Integrador iFood
- [ ] Documentação técnica + política de privacidade
- [ ] Liberação do ambiente sandbox
- [ ] Execução do checklist de homologação (~80 cenários)
- [ ] Aprovação final + termo assinado

### Fase 1 — Conexão e autenticação (1 semana)
- [ ] Migrations: colunas em \`restaurants\`, \`products\`, \`orders\` + tabelas \`ifood_events_log\`, \`ifood_sync_queue\`
- [ ] Edge functions: \`ifood-oauth-callback\`, \`ifood-oauth-refresh\`
- [ ] UI: \`/admin/integracoes/ifood\` com fluxo OAuth completo
- [ ] Criptografia de tokens via pgcrypto

### Fase 2 — Recepção de pedidos (2 semanas)
- [ ] Edge function: \`ifood-poll-events\` (cron 30s)
- [ ] Mapeamento de status iFood → status interno
- [ ] Edge function: \`ifood-update-order-status\` (mão dupla)
- [ ] Indicadores visuais em \`/admin/pedidos\` e \`/admin/kds\`
- [ ] Bloqueio de notificações WhatsApp para canal=ifood
- [ ] Testes com pedidos sandbox

### Fase 3 — Sincronização de cardápio (2 semanas)
- [ ] Triggers SQL para enfileirar sync
- [ ] Edge function: \`ifood-sync-catalog-worker\` (cron 1min)
- [ ] Edge function: \`ifood-sync-catalog-full\` (manual)
- [ ] UI de status por produto + botão "Publicar agora"
- [ ] Mapeamento de categorias
- [ ] Override de preço/descrição por produto

### Fase 4 — Conciliação e relatórios (1 semana)
- [ ] Filtro por canal nos relatórios
- [ ] Métricas comparativas: ticket médio iFood × Direto
- [ ] Importação opcional de avaliações iFood
- [ ] Dashboard "Saúde da integração" (% sincronizado, falhas, último evento)

### Fase 5 — Refinamentos (contínuo)
- [ ] Suporte a promoções iFood
- [ ] Importação de financeiro (repasses)
- [ ] Integração com logística iFood (entregador próprio iFood)

**Tempo total de dev (após homologação): ~6 semanas.**

---

## 11. Riscos e mitigações

| Risco | Mitigação |
|---|---|
| Homologação demorar mais de 60 dias | Iniciar cadastro **agora**, em paralelo a outras prioridades. |
| Rate limit do polling (30s mínimo) | Cron centralizado processa N restaurantes em batch — não 1 cron por loja. |
| Token OAuth expirar e perder pedidos | Cron de refresh roda 1h antes da expiração + alerta no admin se falhar. |
| Cardápio dessincronizar (alterado direto no iFood Gestor) | Polling periódico de \`GET /catalog\` para detectar drift + alerta. |
| Pedido cair em duplicidade | UNIQUE em \`ifood_order_id\` + idempotência por \`ifood_event_id\`. |
| Cliente iFood receber notificação WhatsApp duplicada | Filtro hard-coded: \`channel='ifood'\` nunca dispara notificação. |
| Mudança de API do iFood | Monitorar \`developer.ifood.com.br/changelog\` + suite de testes E2E mensal. |
| Conflito de estoque (vendeu no PDV mas iFood ainda mostra disponível) | Trigger em \`stock_quantity = 0\` força \`PATCH\` imediato no iFood marcando indisponível. |

---

## 12. Decisões pendentes (precisam de validação)

1. **Cobrança:** add-on pago, incluso no Pro, ou grátis? (Recomendação: incluso no Pro+.)
2. **Override de cardápio:** permitir preço diferente entre Marketize e iFood? (Recomendação: sim — taxa do iFood justifica margem maior.)
3. **Fidelidade:** clientes iFood acumulam pontos? (Recomendação: não, por anonimização.)
4. **Cupons:** permitir cupom Marketize em pedido iFood? (Recomendação: não — bloquear na recepção.)
5. **Integração com Rappi/99Food:** seguir mesmo padrão? (Recomendação: arquitetar abstração \`channel\` desde o início.)
6. **Importar histórico de pedidos antigos do iFood?** (Recomendação: não — apenas a partir da conexão.)
7. **Onboarding:** wizard guiado ou apenas botão "Conectar"? (Recomendação: wizard de 3 passos com checklist.)

---

## 13. Próximos passos (antes de codar)

1. **Iniciar cadastro como Integrador iFood** em [developer.ifood.com.br](https://developer.ifood.com.br) — não bloqueia nada e o tempo corre em paralelo.
2. **Definir modelo de cobrança** (seção 9).
3. **Validar com 3-5 clientes** que já vendem no iFood: dor real, expectativas, disposição a pagar.
4. **Estudar concorrência:** Anota.AI, Cardápio Web, Goomer, Saipos — quem oferece, como cobra, o que falta.
5. **Aprovar este doc** e mover status para "Em andamento — Homologação".
6. Após sandbox liberado, iniciar **Fase 1**.

---

## 14. Referências

- Portal do desenvolvedor: https://developer.ifood.com.br
- Documentação API: https://developer.ifood.com.br/pt-BR/docs/references
- Status da plataforma: https://status.ifood.com.br
- Changelog: https://developer.ifood.com.br/pt-BR/docs/changelog
- Comunidade de integradores: grupo no Slack (após aprovação)
`;
