# 🛡️ Plano: Proteção contra banimento de WhatsApp

## 🎯 Diagnóstico atual

Hoje, os disparos (campanhas e automações) chamam `invokeWhatsAppSend` em **loop síncrono `for...of**`, sem nenhum intervalo entre mensagens, sem limite diário, sem checagem de relacionamento e sem opt-out. Isso é exatamente o que dispara os algoritmos anti-spam da Meta/Z-API. Fluxos afetados:

- `src/components/admin/CampaignDialog.tsx` (linhas 145-157) — campanhas em massa.
- `src/components/admin/AutomationsTab.tsx` (linhas 128-142) — execução manual de automações.
- `src/components/admin/CustomerProfile.tsx` — envio individual (mais seguro, mas sem opt-out).

A Z-API e a Meta consideram comportamento "banível":

1. Mensagens para números que **nunca interagiram** com o número remetente.
2. Disparos **simultâneos / sub-segundo** entre mensagens.
3. Mesmo template repetido para **muitos contatos em sequência**.
4. **Sem mecanismo de descadastro** (cliente não consegue parar de receber).
5. **Volumes diários** muito acima do baseline da conta.

## ✅ Estratégia em 4 camadas

### Camada 1 — **Opt-in por relacionamento** (eligibilidade)

Regra de ouro: **só permitir disparo e mensagens para clientes que já têm pedido registrado** no restaurante. Isso já é majoritariamente o caso (o CRM agrega por `customer_phone` da tabela `orders`), mas precisa virar uma **trava server-side**, não só client-side.

**Mudanças:**

- **Edge Function `whatsapp-send**` ganha verificação obrigatória quando `message_type` é `campaign` ou `automation`:
  - Consulta se existe pelo menos 1 pedido em `orders` com aquele `customer_phone` para aquele `restaurant_id`.
  - Se não existir → retorna `403 { error: "no_relationship" }` e **não envia, não loga**.
  - Exceções: `message_type` em `manual` (atendente respondendo conversa ativa < 24h) e `order_status` (notificação transacional do próprio pedido) ficam liberadas.
- `**useCRM**` já filtra por `customer_phone IS NOT NULL`, então o universo de campanhas naturalmente respeita isso. A trava no servidor é a **defesa real** contra alguém burlando pelo client.

### Camada 2 — **Fila com throttling, jitter e janela diurna**

Substituir o loop síncrono por uma **fila persistente** processada em background pela Edge Function existente (mas chamada por um cron a cada 1 min em vez de tudo de uma vez).

**Nova tabela `whatsapp_send_queue**` (migration):

```sql
create table public.whatsapp_send_queue (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  to_phone text not null,
  customer_name text,
  message text,
  image_url text,
  caption text,
  message_type text not null,
  source_id uuid,
  status text not null default 'queued', -- queued | sending | sent | failed | skipped_optout | skipped_no_relationship
  scheduled_for timestamptz not null default now(),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.whatsapp_send_queue (status, scheduled_for) where status = 'queued';
create index on public.whatsapp_send_queue (restaurant_id, created_at desc);
-- RLS: dono do restaurante e super_admin podem ler; insert apenas via edge function (service role)
```

**Nova Edge Function `whatsapp-process-queue**` (cron a cada 1 min, `verify_jwt = false`, validada por header secreto):

- Pega até **N mensagens "due"** por execução, agrupadas por restaurante.
- Para cada restaurante, respeita:
  - **Intervalo mínimo entre mensagens**: 8–15 segundos (com **jitter aleatório** ±30% para não parecer robô).
  - **Limite por minuto**: máx. 4 mensagens/min por restaurante.
  - **Limite diário**: configurável (default **80 msg/dia** — ajustável por restaurante em `restaurants.whatsapp_daily_limit`).
  - **Janela horária permitida**: default 09:00–20:00 (configurável em `restaurants.whatsapp_send_window_start/end`). Fora da janela → reagenda para o próximo início de janela.
- Atualiza `status` da fila e cria registro normal em `whatsapp_messages_log` quando enviado.

`**CampaignDialog` e `AutomationsTab` mudam para apenas enfileirar** (insert em massa na fila com `scheduled_for` espaçado a partir de `now()` — ex.: `now() + i*10s + jitter`). O usuário vê toast: *"Campanha enfileirada — 142 mensagens serão enviadas ao longo das próximas ~30 min."* Isso elimina o teto rígido de 10 envios e dá visibilidade real do progresso.

**Página de monitoramento** (nova aba dentro de CRM → Campanhas, ou em `/admin/whatsapp-api`):

- Status da fila atual: enfileiradas, enviadas hoje, falhas, opt-outs.
- Botão **"Pausar fila"** (define `restaurants.whatsapp_queue_paused = true`) para emergências.
- Botão **"Cancelar campanha X"** (marca todos os `queued` daquela `source_id` como `cancelled`).

### Camada 3 — **Opt-out automático** (descadastro)

**Nova tabela `whatsapp_opt_outs**`:

```sql
create table public.whatsapp_opt_outs (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  customer_phone text not null,
  reason text, -- 'keyword_stop' | 'manual' | 'meta_block'
  created_at timestamptz not null default now(),
  unique (restaurant_id, customer_phone)
);
```

**Mudanças:**

- `**zapi-webhook**` e `**whatsapp-webhook**` (mensagens inbound): ao receber mensagem do cliente, normalizar texto e checar palavras-chave `**PARAR`, `SAIR`, `CANCELAR`, `STOP`, `DESCADASTRAR**` → insert em `whatsapp_opt_outs` + responder automaticamente com confirmação *"Você foi descadastrado das nossas comunicações. Para voltar a receber, responda VOLTAR."* (envio é `manual` então não bloqueia). Também detecta `**VOLTAR`/`RECEBER**` → remove o opt-out.
- **Erro 131026 da Meta** ("recipient is not a valid WhatsApp user") ou bloqueio Z-API no webhook → cria opt-out automático com `reason='meta_block'`.
- `**whatsapp-process-queue**` consulta opt-outs antes de enviar; se existir, marca como `skipped_optout` na fila e **não envia**.
- **CRM e perfil do cliente**: badge "Não receber" visível, botão para opt-out manual feito pelo dono.
- **Footer obrigatório nas campanhas**: o `CampaignDialog` ganha um aviso (não-removível) na composição: *"Adicionando ao final: 'Para parar de receber mensagens, responda PARAR.'"* — texto curto anexado no envio.

### Camada 4 — **Pré-flight de risco no CampaignDialog**

Antes de enfileirar, mostrar um **resumo de segurança** com semáforo:

- ✅ X clientes com pedido confirmado nos últimos 90 dias (baixo risco).
- ⚠️ Y clientes inativos > 90 dias (médio risco — Meta penaliza taxa de bloqueio).
- ❌ Z clientes em opt-out (serão pulados).
- ❌ N clientes que ultrapassam o **limite diário** (serão agendados para amanhã).
- 📊 Tempo estimado de envio: `ceil(total / 4) min`.
- 📅 Janela de envio: hoje 09:00–20:00.

Se a campanha contiver > 200 destinatários OU > 50% inativos > 90 dias, exigir **confirmação dupla** ("Entendo o risco e quero prosseguir").

---

## 📋 Arquivos afetados

**Migrations (schema)**

- `supabase/migrations/<ts>_whatsapp_anti_ban.sql`:
  - cria `whatsapp_send_queue`
  - cria `whatsapp_opt_outs`
  - adiciona `whatsapp_daily_limit`, `whatsapp_send_window_start`, `whatsapp_send_window_end`, `whatsapp_queue_paused` em `restaurants`
  - RLS de ambas as tabelas
  - `pg_cron` agendando `whatsapp-process-queue` a cada 1 min (insert via tool, não via migration — usa secret específica)

**Edge Functions**

- ✏️ `supabase/functions/whatsapp-send/index.ts` — adiciona checagem de relacionamento e de opt-out para `campaign|automation` (defesa server-side mesmo se chamado direto).
- ✏️ `supabase/functions/zapi-webhook/index.ts` — detecta keywords PARAR/VOLTAR e cria/remove opt-out.
- ✏️ `supabase/functions/whatsapp-webhook/index.ts` — idem para a integração Meta.
- ➕ `supabase/functions/whatsapp-process-queue/index.ts` — worker da fila (throttling, jitter, janela, limite diário, opt-out, pausa).
- ➕ `supabase/config.toml` — registra `verify_jwt = false` para `whatsapp-process-queue` (usa header secreto `WHATSAPP_QUEUE_CRON_SECRET`).

**Frontend**

- ✏️ `src/components/admin/CampaignDialog.tsx` — substitui loop direto por insert em fila + tela de pré-flight com semáforo.
- ✏️ `src/components/admin/AutomationsTab.tsx` — mesma troca; toast informa "enfileirado".
- ✏️ `src/components/admin/CustomerProfile.tsx` — botão de opt-out manual + indicador visual quando o cliente está em opt-out.
- ➕ `src/components/admin/whatsapp/QueueMonitor.tsx` — nova aba/painel: enfileiradas, enviadas hoje, falhas, pausar fila, cancelar campanha.
- ✏️ `src/pages/admin/CRM.tsx` ou `/admin/whatsapp-api` — adiciona o `QueueMonitor` como sub-aba.
- ✏️ `src/lib/whatsapp-send.ts` — exporta nova função `enqueueWhatsAppSends(items[])` que faz insert direto em `whatsapp_send_queue` (com fallback para envio direto em casos transacionais).

**Secrets**

- ➕ `WHATSAPP_QUEUE_CRON_SECRET` — para autenticar a chamada do cron na função `whatsapp-process-queue`.

---

## 🔒 Garantias finais

- **Notificações transacionais de pedido** (status: confirmado, pronto, saiu para entrega) **continuam diretas** (não passam pela fila), porque são mensagens de "utility/serviço" disparadas por ação do próprio cliente — risco mínimo de banimento e expectativa de entrega imediata.
- **Conversas 1:1 manuais** do inbox (CRM → Conversas) continuam diretas, pois são respostas dentro da janela de 24h da Meta — categoria "service", grátis e sem risco.
- **Apenas campanhas e automações** (broadcast) passam pela fila + throttling + opt-out. É exatamente onde o risco existe.
- O dono do restaurante mantém **controle total**: pode pausar a fila, cancelar uma campanha em andamento, ajustar limites diários e a janela horária na tela de Configurações.

Tudo isso preserva a UI/UX atual do cardápio público (não mexemos lá) e a organização recente do painel admin.