-- Enum para status de pagamento
DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM (
    'awaiting_payment',
    'paid',
    'expired',
    'failed',
    'refunded'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Adiciona colunas em orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS asaas_payment_id TEXT,
  ADD COLUMN IF NOT EXISTS asaas_customer_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_status public.payment_status,
  ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_qr_code TEXT,
  ADD COLUMN IF NOT EXISTS payment_qr_code_image TEXT,
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_orders_asaas_payment_id ON public.orders(asaas_payment_id) WHERE asaas_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON public.orders(payment_status) WHERE payment_status IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_payment_expires_at ON public.orders(payment_expires_at) WHERE payment_status = 'awaiting_payment';

-- Tabela de log de webhooks
CREATE TABLE IF NOT EXISTS public.payment_webhooks_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID,
  order_id UUID,
  asaas_payment_id TEXT,
  event TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed BOOLEAN NOT NULL DEFAULT false,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_webhooks_log_payment_id ON public.payment_webhooks_log(asaas_payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_webhooks_log_order_id ON public.payment_webhooks_log(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_webhooks_log_created_at ON public.payment_webhooks_log(created_at DESC);

ALTER TABLE public.payment_webhooks_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view own webhook logs"
ON public.payment_webhooks_log
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

CREATE POLICY "Super admins can view all webhook logs"
ON public.payment_webhooks_log
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Habilita realtime para orders (caso ainda não esteja)
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
EXCEPTION
  WHEN duplicate_object THEN null;
  WHEN others THEN null;
END $$;

-- Função para expirar pagamentos pendentes (chamada por cron)
CREATE OR REPLACE FUNCTION public.expire_pending_payments()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  expired_count integer;
BEGIN
  WITH updated AS (
    UPDATE public.orders
    SET payment_status = 'expired',
        status = 'cancelled',
        updated_at = now()
    WHERE payment_status = 'awaiting_payment'
      AND payment_expires_at IS NOT NULL
      AND payment_expires_at < now()
    RETURNING id
  )
  SELECT count(*) INTO expired_count FROM updated;

  RETURN expired_count;
END;
$$;