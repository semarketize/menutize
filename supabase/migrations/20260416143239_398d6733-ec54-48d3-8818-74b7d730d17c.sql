
CREATE TABLE public.customer_messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_name TEXT,
  direction TEXT NOT NULL DEFAULT 'outbound',
  message_text TEXT NOT NULL,
  message_type TEXT NOT NULL DEFAULT 'manual',
  source_id UUID,
  status TEXT NOT NULL DEFAULT 'sent',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_customer_messages_restaurant ON public.customer_messages(restaurant_id);
CREATE INDEX idx_customer_messages_phone ON public.customer_messages(customer_phone);
CREATE INDEX idx_customer_messages_created ON public.customer_messages(created_at DESC);

ALTER TABLE public.customer_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own messages"
ON public.customer_messages
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

CREATE POLICY "Super admins can manage all messages"
ON public.customer_messages
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

ALTER PUBLICATION supabase_realtime ADD TABLE public.customer_messages;
