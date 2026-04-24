-- Tabela de saques (withdrawals) Pagar.me
CREATE TABLE IF NOT EXISTS public.pagarme_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  external_withdrawal_id text,
  amount numeric NOT NULL CHECK (amount > 0),
  fee numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  bank_account_snapshot jsonb,
  requested_by uuid,
  requested_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  failure_reason text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS pagarme_withdrawals_external_id_unique
  ON public.pagarme_withdrawals (external_withdrawal_id)
  WHERE external_withdrawal_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS pagarme_withdrawals_restaurant_idx
  ON public.pagarme_withdrawals (restaurant_id, requested_at DESC);

-- Configuração de saque automático por restaurante
CREATE TABLE IF NOT EXISTS public.pagarme_auto_withdraw_settings (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  frequency text NOT NULL DEFAULT 'weekly' CHECK (frequency IN ('daily', 'weekly')),
  weekday smallint NOT NULL DEFAULT 1 CHECK (weekday BETWEEN 0 AND 6),
  min_balance numeric NOT NULL DEFAULT 50 CHECK (min_balance >= 0),
  last_run_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

-- updated_at triggers
CREATE TRIGGER trg_pagarme_withdrawals_updated_at
  BEFORE UPDATE ON public.pagarme_withdrawals
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_pagarme_auto_withdraw_updated_at
  BEFORE UPDATE ON public.pagarme_auto_withdraw_settings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS
ALTER TABLE public.pagarme_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pagarme_auto_withdraw_settings ENABLE ROW LEVEL SECURITY;

-- Donos do restaurante veem/gerenciam seus próprios saques. Super admin vê tudo.
CREATE POLICY "Owners view their withdrawals"
  ON public.pagarme_withdrawals FOR SELECT
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  );

-- Inserções/updates só pela service role (edge functions). Sem policy de INSERT/UPDATE/DELETE
-- significa que cliente autenticado não escreve direto — apenas service role bypassa RLS.

CREATE POLICY "Owners view auto withdraw settings"
  ON public.pagarme_auto_withdraw_settings FOR SELECT
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'super_admin')
  );

CREATE POLICY "Owners upsert auto withdraw settings"
  ON public.pagarme_auto_withdraw_settings FOR INSERT
  WITH CHECK (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  );

CREATE POLICY "Owners update auto withdraw settings"
  ON public.pagarme_auto_withdraw_settings FOR UPDATE
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  )
  WITH CHECK (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  );

-- Realtime
ALTER TABLE public.pagarme_withdrawals REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.pagarme_withdrawals;