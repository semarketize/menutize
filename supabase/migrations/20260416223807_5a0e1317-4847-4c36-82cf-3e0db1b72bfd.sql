-- 1) Add MP columns to orders (keep asaas_* for backward compatibility)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS mp_payment_id text,
  ADD COLUMN IF NOT EXISTS mp_preference_id text;

CREATE INDEX IF NOT EXISTS idx_orders_mp_payment_id ON public.orders(mp_payment_id);

-- 2) Mercado Pago webhooks log
CREATE TABLE IF NOT EXISTS public.mp_webhooks_log (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id uuid,
  order_id uuid,
  mp_payment_id text,
  event text NOT NULL,
  payload jsonb NOT NULL,
  processed boolean NOT NULL DEFAULT false,
  error_message text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_mp_webhooks_log_payment_id ON public.mp_webhooks_log(mp_payment_id);
CREATE INDEX IF NOT EXISTS idx_mp_webhooks_log_order_id ON public.mp_webhooks_log(order_id);

ALTER TABLE public.mp_webhooks_log ENABLE ROW LEVEL SECURITY;

-- Admins view only their restaurant's webhook logs
CREATE POLICY "Admins can view own mp webhook logs"
  ON public.mp_webhooks_log
  FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  );

-- Super admins manage all
CREATE POLICY "Super admins can manage all mp webhook logs"
  ON public.mp_webhooks_log
  FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Allow service role / anon insert (webhook endpoint runs without JWT)
CREATE POLICY "System can insert mp webhook logs"
  ON public.mp_webhooks_log
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);