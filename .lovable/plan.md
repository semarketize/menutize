

# Central de Atendimento WhatsApp no CRM — Implementacao Progressiva

## Fase 1: Historico Interno de Conversas (agora)

Criar uma interface estilo chat que registra todas as mensagens enviadas pelo sistema (campanhas, cupons, automacoes, mensagens individuais) e permite visualizar uma timeline por cliente.

### O que sera criado

**1. Tabela `customer_messages`**
- `id`, `restaurant_id`, `customer_phone`, `customer_name`
- `direction` (outbound/inbound — comeca so com outbound)
- `message_text` (conteudo enviado)
- `message_type` (campaign, coupon, automation, manual, reply)
- `source_id` (referencia a campaign_id ou automation_id, opcional)
- `status` (sent, delivered, read, failed — comeca sempre como "sent")
- `created_at`
- RLS por `restaurant_id`

**2. Nova aba "Conversas" no CRM**
- Lista de clientes com ultima mensagem, ordenado por mais recente
- Badge com contagem de mensagens por cliente
- Busca por nome/telefone
- Ao clicar, abre painel lateral estilo chat com bolhas de mensagem

**3. Interface de Chat por Cliente**
- Timeline com bolhas de mensagem (outbound a direita, futuro inbound a esquerda)
- Campo para digitar nova mensagem com variaveis disponíveis
- Botao que envia via `wa.me` e registra no banco simultaneamente
- Preview da mensagem com variaveis substituidas
- Indicador de tipo (campanha, cupom, automacao, manual)

**4. Registro automatico de mensagens**
- Ao enviar mensagem individual no perfil do cliente → registra em `customer_messages`
- Ao executar campanha → registra cada envio
- Ao executar automacao → registra cada envio
- Substitui logs avulsos por esse historico unificado

### Fase 2: WhatsApp Business API (futuro)

A arquitetura da Fase 1 ja prepara para integrar a Meta Cloud API:
- Coluna `direction` suporta "inbound" para mensagens recebidas
- Coluna `status` suporta webhooks de delivery/read receipts
- Webhook endpoint (Edge Function) para receber mensagens do cliente
- Notificacoes em tempo real via Supabase Realtime na tabela `customer_messages`
- Envio direto pela API em vez de `wa.me` links

Essa fase requer configuracao de conta WhatsApp Business, template approval pela Meta, e custos por mensagem. Sera implementada quando voce decidir.

## Arquivos a criar/modificar

1. **Migration SQL** — Tabela `customer_messages` com RLS
2. **`src/components/admin/ConversationsTab.tsx`** (novo) — Lista de conversas + painel de chat
3. **`src/hooks/useCRM.ts`** — Query de messages, mutacao para registrar mensagem
4. **`src/pages/admin/CRM.tsx`** — Nova aba "Conversas"
5. **`src/components/admin/CustomerProfile.tsx`** — Registrar envios no banco ao enviar mensagem/cupom
6. **`src/components/admin/AutomationsTab.tsx`** — Registrar envios ao executar automacao
7. **`src/components/admin/CampaignDialog.tsx`** — Registrar envios ao executar campanha

## Detalhes tecnicos

- Interface de chat usa ScrollArea com scroll invertido (mais recente embaixo)
- Bolhas de mensagem com timestamp e tipo (icone de campanha, cupom, etc.)
- Realtime habilitado na tabela `customer_messages` para futuras notificacoes
- Mensagens agrupadas por dia com separador de data

