-- Lock down card_payment_attempts inserts to backend (service role) only
DROP POLICY IF EXISTS "System can insert card attempts" ON public.card_payment_attempts;
CREATE POLICY "Only service role can insert card attempts"
  ON public.card_payment_attempts
  FOR INSERT
  TO authenticated, anon
  WITH CHECK (false);

-- Restrict chargeback evidences to the actual restaurant owner (no global admin fallback)
DROP POLICY IF EXISTS "Owners manage their chargeback evidences" ON public.chargeback_evidences;
CREATE POLICY "Owners manage their chargeback evidences"
  ON public.chargeback_evidences
  FOR ALL
  USING (restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid())))
  WITH CHECK (restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid())));

-- Same fix on the chargeback-evidences storage bucket
DROP POLICY IF EXISTS "Owners manage their chargeback evidences" ON storage.objects;
CREATE POLICY "Owners manage their chargeback evidences"
  ON storage.objects
  FOR ALL
  USING (
    bucket_id = 'chargeback-evidences'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR public.can_manage_restaurant_asset_for_user(auth.uid(), name)
    )
  )
  WITH CHECK (
    bucket_id = 'chargeback-evidences'
    AND (
      public.has_role(auth.uid(), 'super_admin'::app_role)
      OR public.can_manage_restaurant_asset_for_user(auth.uid(), name)
    )
  );
