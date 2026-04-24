-- Tabela de logs por execução do agendador de saque automático
CREATE TABLE public.pagarme_auto_withdraw_runs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  triggered_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  -- 'success' | 'skipped' | 'failed'
  status TEXT NOT NULL,
  -- 'cron' | 'manual'
  trigger_source TEXT NOT NULL DEFAULT 'cron',
  -- motivo de skip ou erro: 'below_min_balance' | 'no_recipient' | 'disabled' | 'wrong_day' | 'api_error' | etc.
  reason TEXT,
  available_balance NUMERIC(12,2),
  min_balance NUMERIC(12,2),
  amount_requested NUMERIC(12,2),
  withdrawal_id UUID REFERENCES public.pagarme_withdrawals(id) ON DELETE SET NULL,
  external_withdrawal_id TEXT,
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_auto_withdraw_runs_restaurant_time
  ON public.pagarme_auto_withdraw_runs(restaurant_id, triggered_at DESC);
CREATE INDEX idx_auto_withdraw_runs_status_time
  ON public.pagarme_auto_withdraw_runs(status, triggered_at DESC);

ALTER TABLE public.pagarme_auto_withdraw_runs ENABLE ROW LEVEL SECURITY;

-- Donos do restaurante leem seus próprios logs
CREATE POLICY "Owners read their auto-withdraw runs"
  ON public.pagarme_auto_withdraw_runs
  FOR SELECT
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  );

-- super_admin tem acesso total
CREATE POLICY "super_admin full access auto-withdraw runs"
  ON public.pagarme_auto_withdraw_runs
  FOR ALL
  USING (public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- Garante coluna last_run_at presente em pagarme_auto_withdraw_settings (já existe, mas idempotente)
ALTER TABLE public.pagarme_auto_withdraw_settings
  ADD COLUMN IF NOT EXISTS last_run_status TEXT,
  ADD COLUMN IF NOT EXISTS last_run_reason TEXT;

-- pg_cron + pg_net (idempotente)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;