-- Tabela de auditoria das execuções de reconciliação com a Pagar.me.
CREATE TABLE IF NOT EXISTS public.pagarme_reconciliation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  trigger_source text NOT NULL DEFAULT 'cron',
  status text NOT NULL DEFAULT 'success',
  duration_ms integer,
  restaurants_scanned integer NOT NULL DEFAULT 0,
  orders_scanned integer NOT NULL DEFAULT 0,
  orders_updated integer NOT NULL DEFAULT 0,
  divergences_found integer NOT NULL DEFAULT 0,
  cash_movements_created integer NOT NULL DEFAULT 0,
  errors_count integer NOT NULL DEFAULT 0,
  error_message text,
  per_restaurant jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reconciliation_runs_triggered_at
  ON public.pagarme_reconciliation_runs (triggered_at DESC);

ALTER TABLE public.pagarme_reconciliation_runs ENABLE ROW LEVEL SECURITY;

-- Super admins podem ver e administrar tudo.
DROP POLICY IF EXISTS "super_admin manage reconciliation runs"
  ON public.pagarme_reconciliation_runs;
CREATE POLICY "super_admin manage reconciliation runs"
  ON public.pagarme_reconciliation_runs
  AS PERMISSIVE
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

-- Donos podem visualizar runs que mencionam seus restaurantes (via per_restaurant).
DROP POLICY IF EXISTS "owners read reconciliation runs"
  ON public.pagarme_reconciliation_runs;
CREATE POLICY "owners read reconciliation runs"
  ON public.pagarme_reconciliation_runs
  AS PERMISSIVE
  FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::app_role)
    AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements(per_restaurant) AS entry
      WHERE (entry->>'restaurant_id')::uuid IN (
        SELECT public.get_user_restaurant_ids(auth.uid())
      )
    )
  );

COMMENT ON TABLE public.pagarme_reconciliation_runs IS
  'Auditoria de cada rodada da rotina periódica de reconciliação com a Pagar.me (saldo + status de pedidos).';