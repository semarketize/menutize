
CREATE TABLE public.card_payment_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  order_id uuid NOT NULL,
  mp_payment_id text,
  status text NOT NULL,
  status_detail text,
  status_detail_pt text,
  amount numeric NOT NULL DEFAULT 0,
  installments integer,
  payment_method_id text,
  last_four text,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_card_attempts_order ON public.card_payment_attempts(order_id, created_at DESC);
CREATE INDEX idx_card_attempts_restaurant ON public.card_payment_attempts(restaurant_id, created_at DESC);
CREATE INDEX idx_card_attempts_mp_payment ON public.card_payment_attempts(mp_payment_id) WHERE mp_payment_id IS NOT NULL;

ALTER TABLE public.card_payment_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view own card attempts"
  ON public.card_payment_attempts FOR SELECT
  TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  );

CREATE POLICY "Super admins can manage all card attempts"
  ON public.card_payment_attempts FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "System can insert card attempts"
  ON public.card_payment_attempts FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "System can update card attempts"
  ON public.card_payment_attempts FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);
