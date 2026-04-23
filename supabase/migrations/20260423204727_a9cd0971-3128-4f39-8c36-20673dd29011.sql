-- Tabela para evidências de chargeback/contestação por pedido
CREATE TABLE IF NOT EXISTS public.chargeback_evidences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  file_path text NOT NULL,
  file_name text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0,
  mime_type text NOT NULL DEFAULT 'application/octet-stream',
  evidence_type text NOT NULL DEFAULT 'other',
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chargeback_evidences_order ON public.chargeback_evidences(order_id);
CREATE INDEX IF NOT EXISTS idx_chargeback_evidences_restaurant ON public.chargeback_evidences(restaurant_id);

ALTER TABLE public.chargeback_evidences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owners manage their chargeback evidences" ON public.chargeback_evidences;
CREATE POLICY "Owners manage their chargeback evidences"
  ON public.chargeback_evidences
  FOR ALL
  TO authenticated
  USING (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    OR public.has_role(auth.uid(), 'admin')
  );

-- Bucket privado para evidências
INSERT INTO storage.buckets (id, name, public)
VALUES ('chargeback-evidences', 'chargeback-evidences', false)
ON CONFLICT (id) DO NOTHING;

-- Políticas de storage: apenas dono do restaurante (path: <restaurant_id>/<order_id>/<file>)
DROP POLICY IF EXISTS "Owners read chargeback evidences" ON storage.objects;
CREATE POLICY "Owners read chargeback evidences"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'chargeback-evidences'
    AND (
      (split_part(name, '/', 1))::uuid IN (SELECT public.get_user_restaurant_ids(auth.uid()))
      OR public.has_role(auth.uid(), 'admin')
    )
  );

DROP POLICY IF EXISTS "Owners upload chargeback evidences" ON storage.objects;
CREATE POLICY "Owners upload chargeback evidences"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'chargeback-evidences'
    AND (split_part(name, '/', 1))::uuid IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  );

DROP POLICY IF EXISTS "Owners delete chargeback evidences" ON storage.objects;
CREATE POLICY "Owners delete chargeback evidences"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'chargeback-evidences'
    AND (
      (split_part(name, '/', 1))::uuid IN (SELECT public.get_user_restaurant_ids(auth.uid()))
      OR public.has_role(auth.uid(), 'admin')
    )
  );