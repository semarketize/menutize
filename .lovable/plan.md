
## Contexto: o que já funciona hoje

Boa notícia — a parte difícil já está pronta. Quando uma campanha é disparada para 1.500 clientes:

1. **`CampaignDialog.tsx`** insere as 1.500 linhas na tabela `whatsapp_send_queue` (status `queued`).
2. O worker **`whatsapp-process-queue`** roda **a cada 1 minuto** via `pg_cron` e processa cada restaurante respeitando:
   - **Pausa de emergência** (`whatsapp_queue_paused`)
   - **Janela horária** (default 09:00–20:00)
   - **Limite diário** (default 80, configurável só pelo super-admin)
   - **Intervalo mínimo entre envios** (default 12s + jitter ±30%) → anti-ban
   - **Opt-outs** (clientes que pediram pra parar)
   - **Sem relacionamento** (clientes sem nenhum pedido)
3. Cada envio bem-sucedido é gravado em `customer_messages` + `whatsapp_messages_log` + status `sent` na fila.
4. **`customer_campaign_logs`** já vincula cada mensagem à campanha de origem via `source_id`.

**Conclusão:** o sistema **já distribui automaticamente** as 1.500 mensagens ao longo dos dias necessários. Para 1.500 clientes com limite de 80/dia, leva **~19 dias**. Tudo no piloto automático — o dono do restaurante não precisa fazer nada manualmente.

## O problema real (UX)

O dono **não enxerga** isso. Ele clica "Enviar campanha", vê o toast "1.500 mensagens na fila" e fica perdido:
- Quem já recebeu? Quem ainda não?
- Quanto tempo vai levar?
- Posso pausar/cancelar?
- E se o WhatsApp desconectar no meio?

E hoje, o limite default de **80/dia é baixo demais** para uma base de 1.500 — vamos subir o default razoável e deixar mais claro pro super-admin.

## O que vou implementar

### 1) Painel de Progresso da Campanha (UI nova)

Em `src/pages/admin/CRM.tsx` aba **Campanhas**, transformar a lista atual num painel rico. Para cada campanha listar:

- **Barra de progresso visual**: `enviadas / total` (ex: 240 / 1.500 = 16%)
- **Status agregado** com badges coloridos:
  - 🟢 Enviadas (`sent`)
  - 🟡 Na fila (`queued` + `sending`)
  - ⏸️ Pausadas hoje (limite diário batido)
  - ⏭️ Puladas (`skipped_optout`, `skipped_no_relationship`)
  - 🔴 Falhadas (`failed`)
- **ETA estimado**: "Conclusão prevista: 14/05 (em ~19 dias úteis)" — calculado a partir de `(restantes / limite_diário)` × dias da janela.
- **Botões de ação por campanha**:
  - **Pausar/Retomar** — atualiza `whatsapp_send_queue` SET status='cancelled' WHERE source_id=X AND status='queued' (pausar) / re-insere as canceladas (retomar).
  - **Cancelar** — cancela todas as restantes em definitivo.
  - **Ver detalhes** → drawer com lista paginada de destinatários: nome, telefone, status, hora de envio, tentativas, último erro.

**Componente novo:** `src/components/admin/crm/CampaignProgressCard.tsx` + `src/components/admin/crm/CampaignDetailsDrawer.tsx`.

**Hook novo:** `src/hooks/useCampaignProgress.ts` — agrega `whatsapp_send_queue` por `source_id` (counts por status) e calcula ETA.

### 2) Preview de cronograma ANTES de disparar

Em `CampaignDialog.tsx`, adicionar bloco de **"Cronograma estimado"** logo abaixo do segmento, com:

> 📅 Esta campanha tem **1.500 mensagens**.
> Limite diário do seu restaurante: **80/dia** entre 09:00 e 20:00.
> **Conclusão prevista: ~19 dias úteis** (até 16/maio).
> O envio será gradual — você pode pausar a qualquer momento.

Assim ele decide com expectativa correta antes de clicar "Enviar".

### 3) Banner de status global da fila

Em `CRM.tsx` (acima das abas), card persistente quando há campanha em andamento:

> ⚡ Você tem **3 campanhas ativas** com **2.340 mensagens** restantes.
> Próximo envio: hoje às 09:00 · Janela: 09h–20h · Limite: 80/dia
> [Ver detalhes] [Pausar todas]

### 4) Subir defaults globais (migration)

A coluna `whatsapp_daily_limit` hoje vem `80`. Para uma base média ser viável, vou:

- Subir o **default da coluna** para `150` em `restaurants` (sem alterar restaurantes existentes — eles já têm o valor escolhido pelo super-admin).
- Adicionar coluna `whatsapp_daily_limit_max` (default `300`) — teto absoluto que o super-admin pode liberar caso a conta da Z-API/restaurante tenha histórico bom.

Isso é só metadado/configuração; quem altera continua sendo só o super-admin (trigger `protect_whatsapp_queue_settings` permanece).

### 5) Notificação automática quando uma campanha grande termina

Quando a última mensagem `queued` de um `source_id` vira `sent`, inserir em `admin_notifications`:
> 🎉 Campanha "Reativação Janeiro" concluída — 1.487 enviadas, 13 puladas.

Vou criar uma **edge function trigger-driven** simples ou um pedaço dentro do próprio `whatsapp-process-queue` que verifica, ao terminar de processar um restaurante, se alguma campanha zerou seu `queued`.

### 6) Reabastecimento "retentar falhadas"

Botão no painel da campanha: **"Retentar falhadas"** — re-enfileira as linhas com `status='failed'` voltando-as para `queued` com `attempts=0` e `scheduled_for=now()`. Vai pra fila normal e respeita os mesmos limites.

## Arquivos afetados

- **Novo:** `src/hooks/useCampaignProgress.ts`
- **Novo:** `src/components/admin/crm/CampaignProgressCard.tsx`
- **Novo:** `src/components/admin/crm/CampaignDetailsDrawer.tsx`
- **Novo:** `src/components/admin/crm/QueueGlobalBanner.tsx`
- **Editar:** `src/pages/admin/CRM.tsx` — reescrever aba "Campanhas" usando os novos componentes + banner global
- **Editar:** `src/components/admin/CampaignDialog.tsx` — bloco "Cronograma estimado" antes do botão enviar
- **Editar:** `supabase/functions/whatsapp-process-queue/index.ts` — emitir `admin_notifications` quando uma campanha conclui
- **Migration nova:** alterar default de `restaurants.whatsapp_daily_limit` para 150 + adicionar `whatsapp_daily_limit_max` (300, super-admin only)

## Fora do escopo

- **Ajuste manual de prioridade** entre campanhas (qual rola primeiro se houver 3 ativas) — hoje é FIFO por `scheduled_for`. Se virar dor, viramos uma issue separada.
- **Templates aprovados pela Meta (HSM)** — continua sendo Z-API com texto livre.
- **Redistribuição automática quando o restaurante fica fechado** — a janela horária já evita envio fora do expediente; dia da semana ainda não é considerado e fica pra um próximo passo se aparecer demanda.

## Resposta direta à sua dúvida

> "Como ele vai saber quais já mandou e quais não?"

Hoje já está gravado em `whatsapp_send_queue.status` por destinatário, mas **não há tela**. Depois desta entrega, na aba **Campanhas** ele vai ver: barra de progresso + lista detalhada por destinatário com data/hora de envio + status, podendo filtrar "ainda não enviados" e exportar CSV se quiser.

> "Vai dividir em 10 dias, como ele programa isso?"

Ele **não programa nada** — o sistema já divide automaticamente respeitando os limites anti-ban da Z-API. Ele só precisa entender o cronograma antes de clicar (preview no dialog) e acompanhar depois (painel de progresso).
