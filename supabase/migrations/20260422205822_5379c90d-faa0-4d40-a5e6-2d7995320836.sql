ALTER TABLE public.whatsapp_integrations
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'meta',
  ADD COLUMN IF NOT EXISTS connection_status text NOT NULL DEFAULT 'disconnected',
  ADD COLUMN IF NOT EXISTS provider_instance_id text,
  ADD COLUMN IF NOT EXISTS provider_client_token text,
  ADD COLUMN IF NOT EXISTS provider_token text,
  ADD COLUMN IF NOT EXISTS connected_phone text,
  ADD COLUMN IF NOT EXISTS country_code text,
  ADD COLUMN IF NOT EXISTS area_code text,
  ADD COLUMN IF NOT EXISTS local_number text,
  ADD COLUMN IF NOT EXISTS qr_code_url text,
  ADD COLUMN IF NOT EXISTS qr_code_base64 text,
  ADD COLUMN IF NOT EXISTS qr_expires_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS last_status_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS webhook_url text,
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.whatsapp_messages_log
  ADD COLUMN IF NOT EXISTS provider_message_id text,
  ADD COLUMN IF NOT EXISTS provider_status text,
  ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'outbound',
  ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS media_url text,
  ADD COLUMN IF NOT EXISTS caption text,
  ADD COLUMN IF NOT EXISTS raw_response jsonb;

ALTER TABLE public.whatsapp_status_config
  ADD COLUMN IF NOT EXISTS message_template_text text,
  ADD COLUMN IF NOT EXISTS media_url text,
  ADD COLUMN IF NOT EXISTS media_caption text,
  ADD COLUMN IF NOT EXISTS send_media boolean NOT NULL DEFAULT false;

UPDATE public.whatsapp_integrations
SET
  provider = COALESCE(provider, 'meta'),
  connection_status = CASE WHEN status = 'connected' THEN 'connected' ELSE COALESCE(connection_status, 'disconnected') END,
  connected_phone = COALESCE(connected_phone, display_phone_number),
  webhook_url = COALESCE(webhook_url, 'https://srywjcuhdbgcsgzdwpzt.supabase.co/functions/v1/whatsapp-webhook'),
  metadata = COALESCE(metadata, '{}'::jsonb)
WHERE true;

UPDATE public.whatsapp_messages_log
SET
  provider_message_id = COALESCE(provider_message_id, meta_message_id),
  provider_status = COALESCE(provider_status, status)
WHERE true;

CREATE INDEX IF NOT EXISTS idx_whatsapp_integrations_provider ON public.whatsapp_integrations(provider);
CREATE INDEX IF NOT EXISTS idx_whatsapp_integrations_connection_status ON public.whatsapp_integrations(connection_status);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_log_provider_message_id ON public.whatsapp_messages_log(provider_message_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_log_direction ON public.whatsapp_messages_log(direction);

ALTER TABLE public.whatsapp_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_status_config ENABLE ROW LEVEL SECURITY;