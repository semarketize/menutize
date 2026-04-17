-- =========================================
-- WhatsApp Cloud API — Infra multi-tenant
-- =========================================

-- 1) Tabela de integrações (1 por restaurante)
CREATE TABLE public.whatsapp_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  waba_id TEXT NOT NULL,
  phone_number_id TEXT NOT NULL,
  display_phone_number TEXT,
  business_name TEXT,
  access_token TEXT NOT NULL, -- token criptografado / armazenado server-side
  status TEXT NOT NULL DEFAULT 'active', -- active | disconnected | error
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_whatsapp_integrations_restaurant ON public.whatsapp_integrations(restaurant_id);
CREATE INDEX idx_whatsapp_integrations_status ON public.whatsapp_integrations(status);

ALTER TABLE public.whatsapp_integrations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their whatsapp integration"
  ON public.whatsapp_integrations
  FOR ALL
  TO authenticated
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  )
  WITH CHECK (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  );

CREATE TRIGGER update_whatsapp_integrations_updated_at
  BEFORE UPDATE ON public.whatsapp_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Templates aprovados (cache local)
CREATE TABLE public.whatsapp_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  meta_template_id TEXT,
  name TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'pt_BR',
  category TEXT NOT NULL, -- UTILITY | MARKETING | AUTHENTICATION
  status TEXT NOT NULL DEFAULT 'PENDING', -- APPROVED | PENDING | REJECTED | DISABLED | PAUSED
  header_text TEXT,
  body_text TEXT NOT NULL,
  footer_text TEXT,
  buttons JSONB DEFAULT '[]'::jsonb,
  variables JSONB DEFAULT '[]'::jsonb, -- ex: [{"index":1,"label":"nome_cliente"}]
  rejection_reason TEXT,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, name, language)
);

CREATE INDEX idx_whatsapp_templates_restaurant ON public.whatsapp_templates(restaurant_id);
CREATE INDEX idx_whatsapp_templates_status ON public.whatsapp_templates(status);

ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their whatsapp templates"
  ON public.whatsapp_templates
  FOR ALL
  TO authenticated
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  )
  WITH CHECK (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  );

CREATE TRIGGER update_whatsapp_templates_updated_at
  BEFORE UPDATE ON public.whatsapp_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Mapeamento status -> template
CREATE TABLE public.whatsapp_status_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_status public.order_status NOT NULL,
  template_id UUID REFERENCES public.whatsapp_templates(id) ON DELETE SET NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  variable_mapping JSONB DEFAULT '{}'::jsonb, -- ex: {"1":"customer_name","2":"order_number","3":"total_amount"}
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, order_status)
);

CREATE INDEX idx_whatsapp_status_config_restaurant ON public.whatsapp_status_config(restaurant_id);

ALTER TABLE public.whatsapp_status_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their whatsapp status config"
  ON public.whatsapp_status_config
  FOR ALL
  TO authenticated
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  )
  WITH CHECK (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  );

CREATE TRIGGER update_whatsapp_status_config_updated_at
  BEFORE UPDATE ON public.whatsapp_status_config
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 4) Log de mensagens enviadas
CREATE TABLE public.whatsapp_messages_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  to_phone TEXT NOT NULL,
  template_name TEXT,
  meta_message_id TEXT,
  status TEXT NOT NULL DEFAULT 'queued', -- queued | sent | delivered | read | failed
  error_code TEXT,
  error_message TEXT,
  payload JSONB,
  sent_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_whatsapp_messages_log_restaurant ON public.whatsapp_messages_log(restaurant_id);
CREATE INDEX idx_whatsapp_messages_log_order ON public.whatsapp_messages_log(order_id);
CREATE INDEX idx_whatsapp_messages_log_status ON public.whatsapp_messages_log(status);
CREATE INDEX idx_whatsapp_messages_log_meta_id ON public.whatsapp_messages_log(meta_message_id);
CREATE INDEX idx_whatsapp_messages_log_created ON public.whatsapp_messages_log(created_at DESC);

ALTER TABLE public.whatsapp_messages_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners view their whatsapp logs"
  ON public.whatsapp_messages_log
  FOR SELECT
  TO authenticated
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  );

-- Inserts/updates só pelo service role (edge functions)
-- Não cria policy de INSERT/UPDATE/DELETE para authenticated → bloqueado por padrão