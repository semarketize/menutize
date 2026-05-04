
# Suporte estilo "chat ao vivo" (Hostinger/HostGator)

Hoje o suporte funciona como tickets assíncronos (`support_tickets` + `support_ticket_messages`). Vamos evoluir para uma experiência de chat ao vivo, mantendo a base que já existe e adicionando: presença de atendentes, fila com posição/tempo de espera, atribuição em tempo real e digitação ao vivo.

## O que o dono do restaurante verá

- Botão flutuante de Suporte no painel admin abre um **widget de chat lateral** (em vez do form de ticket atual).
- Ao iniciar o atendimento:
  - Se houver atendente online: cai direto em "Conectando…" → "Você está conversando com **Ana**".
  - Se a fila estiver cheia: mostra **posição na fila** ("3º na fila") e **tempo médio de espera estimado** ("~4 min").
  - Indicação clara de status: `Aguardando`, `Em atendimento`, `Encerrado`.
  - Indicador de "atendente está digitando…", avatar/nome do atendente, horário das mensagens.
- Histórico de conversas anteriores acessível dentro do widget.
- Se nenhum atendente estiver online: mensagem clara ("Nosso time está offline. Deixe sua mensagem que respondemos por aqui assim que voltarmos") e o chat vira ticket assíncrono (igual hoje).

## O que o Super Admin verá em `/superadmin/atendimento`

- Nova aba **Chat ao vivo** com 3 colunas:
  1. **Fila** (clientes esperando, em ordem de chegada, com tempo de espera correndo).
  2. **Minhas conversas** (conversas atribuídas ao atendente logado).
  3. **Painel da conversa** selecionada (mensagens em tempo real, dados do restaurante, ações: encerrar, transferir, marcar resolvido).
- Toggle **"Estou online / ausente"** no topo (controla presença e disponibilidade para receber novos chats).
- Lista lateral de **atendentes online** com status (online, ausente, em atendimento — quantas conversas ativas).
- Indicadores no topo: chats na fila, tempo médio de espera nas últimas 24h, conversas ativas.
- Notificação sonora + badge pulsante quando um novo chat entra na fila.

## Modelo de dados (novo)

Mantemos `support_tickets` como o "ticket pai" e adicionamos camada de chat:

- **`support_chat_sessions`** — uma sessão de chat por atendimento.
  - `id`, `ticket_id` (FK ticket, nullable até o ticket ser criado), `restaurant_id`, `created_by` (admin), `assigned_agent_id` (super_admin), `status` (`waiting`, `active`, `ended`), `queue_position` (calculado), `started_at`, `assigned_at`, `ended_at`, `wait_seconds`, `rating`, `rating_comment`.
- **`support_chat_messages`** — substitui o uso do `support_ticket_messages` para o fluxo de chat (mantemos a tabela antiga para tickets já criados).
  - `session_id`, `author_id`, `author_role` (`admin` | `agent` | `system`), `message`, `read_at`, `created_at`.
- **`support_agent_presence`** — uma linha por super_admin que pode atender.
  - `agent_id` PK, `status` (`online`, `away`, `offline`), `last_heartbeat_at`, `active_chats_count`, `display_name`, `avatar_url`.
- **`support_chat_typing`** — estado efêmero para "está digitando" (`session_id`, `user_id`, `updated_at`).

Funções SQL (security definer):
- `start_support_chat(restaurant_id, subject)` → cria sessão `waiting`, retorna posição na fila.
- `claim_next_chat(agent_id)` → pega próximo da fila, marca `active`, atualiza `assigned_agent_id`, calcula `wait_seconds`.
- `end_support_chat(session_id, rating?, comment?)` → fecha, atualiza `active_chats_count` do agente.
- `agent_heartbeat(status)` → upsert em `support_agent_presence`, marca offline automaticamente quem não bateu heartbeat há > 60s.
- View `support_queue_view` retornando sessões `waiting` ordenadas + tempo médio de espera (últimas 24h).

RLS (resumo):
- Admin do restaurante: lê/escreve apenas suas próprias sessões e mensagens.
- Super admin: full access.
- Presença: super_admin lê/escreve a sua; admins leem só `count(online)` via RPC pública (`get_support_agents_online_count`).

## Realtime

Ativar `supabase_realtime` para: `support_chat_sessions`, `support_chat_messages`, `support_agent_presence`, `support_chat_typing`.

- Widget do admin assina sua própria sessão (mensagens, status, agente atribuído) + canal global `support:agents-online` para mostrar se há atendente.
- Painel super admin assina toda a fila (`status=waiting`) e cada conversa ativa do agente.
- Heartbeat de presença a cada 25s enquanto o painel super admin estiver aberto.

## UI — arquivos novos/alterados

Restaurante (admin):
- `src/components/support/SupportChatWidget.tsx` — widget flutuante (header com status, lista de mensagens, input, indicador de digitação, posição na fila).
- `src/components/support/SupportChatHistory.tsx` — lista de conversas passadas.
- `src/hooks/useSupportChatSession.ts` — orquestra criar/recuperar sessão, mensagens e realtime.
- `src/hooks/useAgentsAvailability.ts` — retorna `agentsOnline`, `avgWaitSeconds`.
- Atualizar `SupportFAB` para abrir o widget novo (mantendo opção "Enviar feedback").

Super Admin:
- `src/pages/superadmin/SuperSupport.tsx` — adicionar aba **Chat ao vivo**.
- `src/components/superadmin/support/LiveChatBoard.tsx` — layout 3 colunas (fila / minhas / conversa).
- `src/components/superadmin/support/AgentPresenceToggle.tsx` — online/ausente + heartbeat.
- `src/components/superadmin/support/ChatConversationPanel.tsx` — thread + ações.
- `src/hooks/useSupportQueue.ts`, `src/hooks/useAgentPresence.ts`, `src/hooks/useLiveChatConversation.ts`.
- Som + badge pulsante em `SuperAdminLayout` quando entra novo chat (reaproveitar padrão de notificações de pedido).

## Fluxo resumido

```text
Admin clica Suporte
  → start_support_chat() → session waiting, posição N
  → widget mostra "N na fila, ~X min"
Super admin online clica "Atender"
  → claim_next_chat() → status=active, assigned_at=now()
  → ambos veem mensagens em realtime
Encerramento
  → end_support_chat() → pede nota (1-5) ao admin
  → ticket_id é preenchido (cria support_ticket vinculado para histórico)
```

## Detalhes técnicos importantes

- Limite de chats simultâneos por agente (config): `max_concurrent_chats=3`. `claim_next_chat` respeita isso.
- Auto-offline: trigger/cron marca agentes com `last_heartbeat_at < now()-60s` como `offline` e libera seus chats ativos para `waiting` com aviso "atendente desconectou, reatribuindo…".
- Tempo de espera estimado = média de `wait_seconds` das últimas 50 sessões finalizadas nas últimas 24h, fallback 5 min.
- `support_chat_typing` limpo via TTL (delete linhas com `updated_at < now()-10s` em cada leitura).
- Manter compatibilidade: o `SupportTicketDialog` atual vira "Abrir ticket assíncrono" (fallback quando ninguém online), reutilizando `support_tickets`.
- Reaproveitar `validate_support_ticket` e padrões de RLS já existentes (`has_role`, `get_user_restaurant_ids`).

## Fora do escopo desta etapa

- Anexos no chat (imagem/arquivo) — fica para uma próxima.
- Transferência de chat entre agentes — adicionar depois (placeholder de UI já preparado).
- Chatbot/IA respondendo antes do humano.
