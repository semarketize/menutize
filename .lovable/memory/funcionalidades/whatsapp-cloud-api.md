---
name: WhatsApp Cloud API multi-tenant
description: Integração oficial Meta WhatsApp Cloud API por restaurante (Embedded Signup). Tabelas whatsapp_integrations/templates/status_config/messages_log. Edge functions: exchange-code, disconnect, sync-templates, send, webhook (público com HMAC). Página /admin/whatsapp-api. Cada restaurante usa próprio número e paga direto à Meta.
type: feature
---
Arquitetura: cada restaurante conecta sua própria conta WABA via Embedded Signup. Tokens guardados em `whatsapp_integrations` (1 por restaurante, RLS). Templates sincronizados da Meta em `whatsapp_templates`. Mapeamento status→template em `whatsapp_status_config`. Log de envios + delivery em `whatsapp_messages_log`.

Edge functions:
- `whatsapp-exchange-code` — troca code OAuth por access token, valida ownership do restaurante, registra phone metadata, inscreve app no WABA.
- `whatsapp-disconnect` — remove integração.
- `whatsapp-sync-templates` — busca message_templates da Meta e popula whatsapp_templates (extrai variáveis {{n}}).
- `whatsapp-send` — envia template (autenticado) via /messages, loga sent/failed.
- `whatsapp-webhook` — público (verify_jwt=false), GET valida hub.verify_token, POST valida HMAC SHA256 com META_APP_SECRET, atualiza status delivered/read/failed e salva inbound em customer_messages.

Secrets: META_APP_ID, META_APP_SECRET, META_WHATSAPP_WEBHOOK_VERIFY_TOKEN, META_GRAPH_API_VERSION (v21.0).

Webhook URL público: `https://<project>.supabase.co/functions/v1/whatsapp-webhook` — admin precisa colar no Meta Developer + verify_token igual ao secret + subscrever fields `messages` e `message_template_status_update`.

Pendente: hook em Orders.tsx para disparar template automaticamente ao mudar status (depende de templates aprovados pela Meta). Fallback wa.me continua ativo.
