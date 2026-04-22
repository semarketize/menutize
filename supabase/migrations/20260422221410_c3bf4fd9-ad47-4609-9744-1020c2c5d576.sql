DROP POLICY IF EXISTS "System can insert WhatsApp webhook events" ON public.whatsapp_webhook_events;

CREATE POLICY "System can insert WhatsApp webhook events"
ON public.whatsapp_webhook_events
FOR INSERT
TO anon, authenticated
WITH CHECK (
  restaurant_id IS NOT NULL
  AND provider = 'zapi'
  AND length(trim(event_type)) > 0
);