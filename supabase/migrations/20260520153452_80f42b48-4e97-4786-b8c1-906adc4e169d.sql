CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid,
  actor_role text,
  restaurant_id uuid,
  action text NOT NULL,
  target_type text,
  target_id text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created_at ON public.audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_restaurant_created ON public.audit_log (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON public.audit_log (action);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor ON public.audit_log (actor_user_id);

ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Leitura: super_admin vê tudo; dono do restaurante vê apenas o seu.
CREATE POLICY "audit_log_select_super_admin"
ON public.audit_log
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "audit_log_select_restaurant_owner"
ON public.audit_log
FOR SELECT
TO authenticated
USING (
  restaurant_id IS NOT NULL
  AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
);

-- Sem policies de INSERT/UPDATE/DELETE => apenas service role consegue gravar.