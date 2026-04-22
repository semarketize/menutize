CREATE TABLE public.whatsapp_webhook_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL,
  provider TEXT NOT NULL DEFAULT 'zapi',
  event_type TEXT NOT NULL,
  direction TEXT,
  event_status TEXT,
  customer_phone TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload_summary TEXT,
  source_instance_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view own WhatsApp webhook events"
ON public.whatsapp_webhook_events
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (
    SELECT get_user_restaurant_ids(auth.uid())
  )
);

CREATE POLICY "Super admins can manage all WhatsApp webhook events"
ON public.whatsapp_webhook_events
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "System can insert WhatsApp webhook events"
ON public.whatsapp_webhook_events
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

CREATE INDEX idx_whatsapp_webhook_events_restaurant_created_at
ON public.whatsapp_webhook_events (restaurant_id, created_at DESC);

CREATE INDEX idx_whatsapp_webhook_events_restaurant_event_type
ON public.whatsapp_webhook_events (restaurant_id, event_type);

CREATE INDEX idx_whatsapp_webhook_events_restaurant_phone
ON public.whatsapp_webhook_events (restaurant_id, customer_phone);