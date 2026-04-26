## Visão de produto

Hoje a página `/admin/whatsapp-api` é só um "monitor de QR e status" — útil enquanto o restaurante está se conectando, mas vira uma tela morta depois que a sessão entra em `connected`. A proposta é transformá-la em **o painel operacional do WhatsApp do restaurante**: inbox de conversas (com respostas dos clientes via Z-API), histórico de mensagens automáticas (status de pedido, campanhas, cupons) e um espaço enxuto para o status da conexão / re-pareamento.

A transição é automática: quando `zapiSetupState === "connected"`, o layout muda — o foco deixa de ser o QR e passa a ser as conversas.

---

## Arquitetura nova

### 1. Webhook Z-API (inbound) — peça que falta

A Z-API entrega mensagens recebidas via webhook configurável por instância. Hoje só o webhook da Meta Cloud API insere em `customer_messages`. Sem inbound Z-API, o painel mostraria apenas mensagens enviadas pelo restaurante — não dá para "gerenciar" nada.

**Edge function nova:** `zapi-webhook` (`verify_jwt = false`, pública)
- Recebe POST da Z-API com payload de mensagem recebida (`type: "ReceivedCallback"`).
- Valida com header `Client-Token` (compara com `provider_client_token` da `whatsapp_integrations` correspondente — encontra a integração pelo `instanceId` no payload).
- Para `type === "ReceivedCallback"` e `fromMe === false`: insere em `customer_messages` com `direction='inbound'`, `message_type='whatsapp'`, `status='received'`, salvando `customer_phone` (normalizado) e `customer_name` (do `senderName`).
- Suporta payloads de texto, imagem (salva caption), e áudio/documento (registra como "[mídia]" no message_text por enquanto, com `payload` preservado em `whatsapp_messages_log` para inspeção).
- Para `type === "MessageStatusCallback"`: atualiza `whatsapp_messages_log` por `provider_message_id` com `delivered_at` / `read_at` / `failed_at` conforme `status` (`SENT`, `RECEIVED`, `READ`, `FAILED`).
- Loga tudo em `whatsapp_webhook_events` (tabela já existente) para diagnóstico.

**Configuração da URL no Super Admin:** vou adicionar, no diálogo de provisionamento Z-API que já existe no Super Admin (`SuperPaymentRecipients` / area de Z-API), uma seção que mostra a URL do webhook a colar nas configurações da instância Z-API: `https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/zapi-webhook`. Com instrução clara de qual evento ativar (On Receive + On Message Status).

### 2. Coluna `read_at` em `customer_messages`

Migration:
```sql
ALTER TABLE public.customer_messages
  ADD COLUMN read_at timestamptz NULL;

CREATE INDEX idx_customer_messages_unread
  ON public.customer_messages (restaurant_id, customer_phone)
  WHERE direction = 'inbound' AND read_at IS NULL;
```

Função `mark_conversation_read(_restaurant_id uuid, _phone text)` SECURITY DEFINER — o frontend chama via RPC quando abre uma conversa e marca todas as inbound não lidas daquele telefone como lidas (atomicidade + bypass de RLS quando necessário).

### 3. Reestruturação da página `/admin/whatsapp-api`

Quando **não conectado** (estados `not_configured`, `ready_for_qr`, `pending_qr`, `awaiting_sync`, `error`, ou `isExternallyDisconnected`), a página continua sendo o painel de onboarding que existe hoje (QR, instruções, status). Só com algumas melhorias visuais menores.

Quando **conectado**, a página vira um layout em **3 abas** (`<Tabs>` do shadcn):

#### Aba 1 — **Conversas** (default ao conectar)

Layout split estilo WhatsApp Web, mas dentro do container do admin:

- **Coluna esquerda (320–400px):** lista de conversas
  - Avatar (ícone genérico), nome (do `customer_name` mais recente ou fallback no telefone), preview da última mensagem, timestamp relativo ("há 5 min", "ontem", "12/04").
  - Badge azul com contador de não lidas (count de `direction='inbound' AND read_at IS NULL` daquele telefone).
  - Busca por nome/telefone no topo.
  - Filtros: "Todas" / "Não lidas" / "Com pedidos" (cruza com `orders` por `customer_phone`).
  - Ordenação por `last_message_at desc`.
- **Coluna direita:** detalhe da conversa
  - Header: nome, telefone, badge "Cliente desde dd/mm" se existe em `orders`, botão "Ver no CRM" (link para perfil do cliente), botão "Ver pedidos".
  - Bolhas de mensagem (estilo WhatsApp): outbound à direita (cor primária), inbound à esquerda (cinza). Agrupadas por dia ("Hoje", "Ontem", "12/04/2026").
  - Indicador ✓ enviado, ✓✓ entregue, ✓✓ azul lido (baseado em `whatsapp_messages_log` join por `provider_message_id`/`source_id` quando aplicável; senão só status do `customer_messages`).
  - Composer fixo embaixo: textarea autoresize, contador de variáveis CRM `{nome}`, `{ultimo_produto}` etc (mesmo padrão do ConversationsTab atual), botão enviar (Cmd+Enter).
  - Suporte a anexar imagem (já existe no `whatsapp-send` via `image_url` + `caption`) — botão de upload que sobe pro bucket `restaurant-assets/whatsapp/...` e envia.
  - Ao abrir uma conversa, dispara `mark_conversation_read` e invalida queries.
- **Estado vazio:** ilustração + "Nenhuma conversa ainda. Quando seus clientes responderem ou você enviar uma mensagem, ela aparece aqui."
- **Realtime:** subscribe em `customer_messages` filtrando por `restaurant_id` (canal único, padrão já usado em `ConversationsTab`). Som de notificação para inbound novas, toast discreto, badge no menu lateral atualiza.

#### Aba 2 — **Mensagens automáticas**

Tabela / lista do `whatsapp_messages_log` filtrada para envios automáticos (origem `order_status`, `automation`, `campaign`):

- Filtros: tipo (status pedido / campanha / cupom / manual), status (sent / delivered / read / failed), período (hoje / 7d / 30d / custom), busca por telefone.
- Colunas: telefone, tipo+template, mensagem (truncada, expansível), status (badge colorido com ✓✓ azul/ ⚠️ falha), pedido relacionado (link para `/admin/orders/:id` se `order_id` presente), data/hora.
- Linha expandida: payload completo, `error_message` se falhou, botão "Reenviar" (refaz a chamada para `whatsapp-send` com mesmo destino e texto).
- Métricas no topo (cards): "Enviadas hoje", "Taxa de entrega 7d", "Falhas 7d", "Lidas 7d" — cálculos simples sobre `whatsapp_messages_log`.
- Export CSV.

#### Aba 3 — **Status da conexão**

Mantém o conteúdo atual (versão enxuta):
- Card único com: número conectado, último sync, badge de status, botões "Atualizar status" / "Desconectar" / "Gerar novo QR" (esse último abre alert de confirmação porque desloga a sessão).
- Bloco "Como funciona" colapsado por padrão.
- Painel de diagnóstico (já existe `whatsapp-instance-diagnostics`) num accordion.

A aba ativa por padrão depende do estado:
- Conectado + tem conversas → "Conversas"
- Conectado + nenhuma conversa ainda → "Conversas" (mostra empty state)
- Desconectado → não há tabs, só o painel de QR atual

### 4. Refatoração: mover `ConversationsTab` para `/whatsapp-api`

O componente `ConversationsTab` que vive hoje no CRM tem ~80% do que precisamos. Vou:

1. Renomear conceitualmente para `WhatsAppInbox` (novo arquivo `src/components/admin/whatsapp/WhatsAppInbox.tsx`) já com as melhorias acima (unread persistente, indicadores ✓✓, anexar imagem, ações cabeçalho, realtime via canal único).
2. Removê-lo do CRM. No lugar, adicionar um botão "Abrir conversa" no `CustomerProfile.tsx` que linka para `/admin/whatsapp-api?phone=<phone>` (a página lê o query param e abre direto a conversa).
3. A aba "Conversas" hoje no CRM (`pages/admin/CRM.tsx`) vira um link/card "Conversas no WhatsApp → abrir painel" para evitar duplicação.

### 5. Status de delivery enriquecido

Para os ✓✓ funcionarem, preciso correlacionar `customer_messages` outbound com `whatsapp_messages_log`. Hoje os dois são inseridos no `whatsapp-send` mas sem FK. Solução leve, sem migration extra:

- Em `whatsapp-send`, ao inserir em `customer_messages`, preenche `source_id` com o `id` do `whatsapp_messages_log` que acabou de criar.
- O frontend faz join client-side: para mensagens outbound, busca o log correspondente pelo `source_id` para pegar `delivered_at`/`read_at`.

(Alternativa mais limpa seria adicionar coluna `message_log_id` em `customer_messages`, mas `source_id` já existe e está vazio para esses casos, então reaproveito.)

---

## Mudanças no banco

Migration única:

```sql
-- 1. read_at para controle de não-lidas
ALTER TABLE public.customer_messages
  ADD COLUMN IF NOT EXISTS read_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_customer_messages_unread
  ON public.customer_messages (restaurant_id, customer_phone)
  WHERE direction = 'inbound' AND read_at IS NULL;

-- 2. Função para marcar conversa como lida
CREATE OR REPLACE FUNCTION public.mark_conversation_read(
  _restaurant_id uuid,
  _phone text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _updated integer;
BEGIN
  -- Validação: usuário precisa ser owner do restaurante ou super_admin
  IF NOT (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR _restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE public.customer_messages
     SET read_at = now()
   WHERE restaurant_id = _restaurant_id
     AND customer_phone = _phone
     AND direction = 'inbound'
     AND read_at IS NULL;

  GET DIAGNOSTICS _updated = ROW_COUNT;
  RETURN _updated;
END;
$$;
```

Sem alteração de RLS (as policies existentes já cobrem leitura/escrita de `customer_messages` para owner e super_admin).

---

## Edge functions — novas e alteradas

### Nova: `supabase/functions/zapi-webhook/index.ts`
- Pública (`verify_jwt = false` em `supabase/config.toml`).
- Validação de `Client-Token` no header.
- Parsing do payload Z-API (formatos `ReceivedCallback`, `MessageStatusCallback`, `DeliveryCallback`).
- Insert em `customer_messages` (inbound) e/ou update em `whatsapp_messages_log` (status).
- Log em `whatsapp_webhook_events`.

### Alterada: `supabase/functions/whatsapp-send/index.ts`
- Pega o `id` do log inserido e usa como `source_id` no insert de `customer_messages` para correlação.

---

## Arquivos do frontend

**Novos:**
- `src/components/admin/whatsapp/WhatsAppInbox.tsx` — split inbox completo, com unread, realtime, composer, anexos.
- `src/components/admin/whatsapp/WhatsAppAutomaticMessages.tsx` — tabela filtrada de logs com métricas e reenvio.
- `src/components/admin/whatsapp/WhatsAppConnectionPanel.tsx` — extrai o painel de status atual em componente próprio (reaproveitado quando desconectado e na aba 3).
- `src/components/admin/whatsapp/MessageBubble.tsx` — bolha individual com indicadores ✓/✓✓.

**Alterados:**
- `src/pages/admin/WhatsAppApi.tsx` — vira shell com lógica de "conectado vs não" e Tabs.
- `src/hooks/useWhatsAppIntegration.ts` — expor `markConversationRead(phone)` via RPC; adicionar contagem global de não lidas para o badge no menu.
- `src/components/AdminSidebar.tsx` — badge azul no item "WhatsApp API" quando há mensagens não lidas (consome contagem do hook).
- `src/components/admin/ConversationsTab.tsx` — desativado/removido do CRM. (Mantido se você preferir, mas o plano é remover para evitar duplicação.)
- `src/pages/admin/CRM.tsx` — substitui aba Conversas por card "Abrir painel WhatsApp →".
- `src/components/admin/CustomerProfile.tsx` — adiciona botão "Abrir conversa no WhatsApp" que linka `/admin/whatsapp-api?phone=...`.
- `src/components/superadmin/RestaurantPaymentDrillSheet.tsx` (ou onde for o setup Z-API atual) — mostra a URL de webhook para colar na Z-API + checkbox "Webhook configurado" para registro.

---

## UX / UI — diretrizes seniores aplicadas

- **Hierarquia clara:** ao conectar, o usuário não vê mais o QR — vê suas conversas. Princípio de "show me the value, not the setup".
- **Feedback realtime:** som de notificação só uma vez por mensagem (cooldown 2s), toast só se a aba não estiver focada na conversa.
- **Acessibilidade:** todos os botões com `aria-label`, navegação por teclado entre conversas (↑/↓), `Enter` envia, `Shift+Enter` quebra linha.
- **Mobile:** abaixo de `md`, vira navegação tipo iOS — lista cobre tela inteira, ao tocar uma conversa o detalhe entra com slide. Botão voltar no header.
- **Empty states ricos:** ilustração + texto orientando a primeira ação (ex: "Sua primeira conversa começa quando um cliente responder uma notificação automática ou quando você abrir o perfil dele no CRM e enviar uma mensagem.").
- **Loading:** skeletons específicos por seção (lista vs detalhe), nunca a página toda em branco.
- **Badge de não lidas:** segue o padrão WhatsApp — badge verde/azul circular pequeno, count >99 vira "99+".
- **Indicadores de envio:** ✓ cinza (sent) → ✓✓ cinza (delivered) → ✓✓ azul (read) → ⚠ vermelho (failed, com tooltip do erro). Padrão universal, zero ambiguidade.
- **Cores e tokens:** uso exclusivo do design system existente (tokens semânticos do `index.css`), nada hardcoded — coerência com o resto do admin.

---

## Ordem de execução

1. Migration (read_at + função RPC).
2. Edge function `zapi-webhook` + alteração no `whatsapp-send` (source_id).
3. Componente `WhatsAppInbox` + sub-componentes (MessageBubble, etc).
4. Componente `WhatsAppAutomaticMessages` (logs filtrados).
5. Componente `WhatsAppConnectionPanel` (extração).
6. Refatoração de `WhatsAppApi.tsx` (shell + tabs + lógica conectado/não).
7. Hook expandido (`useWhatsAppIntegration`) + badge no sidebar.
8. Remoção do `ConversationsTab` do CRM + redirect/link no CustomerProfile.
9. UI no Super Admin para mostrar URL do webhook Z-API.

---

## O que NÃO entra neste loop

- Templates de mensagem aprovados pela Meta (não se aplica à Z-API).
- Encaminhamento de mensagens, etiquetas/tags por conversa, atribuição a operadores — fica para um próximo loop se você quiser CRM operacional pesado.
- Suporte completo a áudio/vídeo (vai como "[mídia recebida]" + link para o JSON do payload por ora; player nativo fica para depois).
- Notificação push fora da aba (browser notifications) — som + toast resolvem 90% dos casos.