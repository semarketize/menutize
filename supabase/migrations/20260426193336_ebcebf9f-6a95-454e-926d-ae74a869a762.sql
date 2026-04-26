-- 1) FILA DE ENVIO
CREATE TABLE IF NOT EXISTS public.whatsapp_send_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  to_phone text NOT NULL,
  customer_name text,
  message text,
  image_url text,
  caption text,
  message_type text NOT NULL,           -- 'campaign' | 'automation'
  source_id uuid,                       -- campaign id / automation id
  status text NOT NULL DEFAULT 'queued',
  -- queued | sending | sent | failed | skipped_optout | skipped_no_relationship | cancelled | skipped_daily_limit
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_wa_queue_due
  ON public.whatsapp_send_queue (scheduled_for)
  WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS idx_wa_queue_restaurant_created
  ON public.whatsapp_send_queue (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_wa_queue_source
  ON public.whatsapp_send_queue (source_id)
  WHERE source_id IS NOT NULL;

ALTER TABLE public.whatsapp_send_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read own queue"
  ON public.whatsapp_send_queue FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  );

-- Admin pode cancelar (UPDATE) suas mensagens enfileiradas para parar uma campanha em andamento.
CREATE POLICY "Admins cancel own queued messages"
  ON public.whatsapp_send_queue FOR UPDATE
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  )
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  );

CREATE POLICY "Super admins manage all queue"
  ON public.whatsapp_send_queue FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- INSERT: feito apenas pelo servidor (service role bypass RLS) ou super admin.
-- Assim o admin nunca consegue enfileirar burlando a verificação de relacionamento.

CREATE TRIGGER trg_wa_queue_updated_at
  BEFORE UPDATE ON public.whatsapp_send_queue
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 2) OPT-OUTS
CREATE TABLE IF NOT EXISTS public.whatsapp_opt_outs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  customer_phone text NOT NULL,
  reason text,                          -- 'keyword_stop' | 'manual' | 'meta_block'
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, customer_phone)
);

CREATE INDEX IF NOT EXISTS idx_wa_optouts_restaurant
  ON public.whatsapp_opt_outs (restaurant_id);

ALTER TABLE public.whatsapp_opt_outs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own opt-outs"
  ON public.whatsapp_opt_outs FOR ALL
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  )
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  );

CREATE POLICY "Super admins manage all opt-outs"
  ON public.whatsapp_opt_outs FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));


-- 3) CONFIGS DE ENVIO NO RESTAURANTE
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS whatsapp_daily_limit integer NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS whatsapp_send_window_start smallint NOT NULL DEFAULT 9,    -- 0..23
  ADD COLUMN IF NOT EXISTS whatsapp_send_window_end smallint NOT NULL DEFAULT 20,     -- 0..23 (exclusivo)
  ADD COLUMN IF NOT EXISTS whatsapp_min_interval_seconds smallint NOT NULL DEFAULT 12,
  ADD COLUMN IF NOT EXISTS whatsapp_queue_paused boolean NOT NULL DEFAULT false;