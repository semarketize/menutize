
-- 1. Restaurants: revoke sensitive columns from anon (still readable by authenticated owners)
REVOKE SELECT (kitchen_access_code, waiter_access_code) ON public.restaurants FROM anon;

-- 2. pagarme_auto_withdraw_settings: restrict policies to authenticated role only
DROP POLICY IF EXISTS "Owners view auto withdraw settings" ON public.pagarme_auto_withdraw_settings;
DROP POLICY IF EXISTS "Owners update auto withdraw settings" ON public.pagarme_auto_withdraw_settings;
DROP POLICY IF EXISTS "Owners upsert auto withdraw settings" ON public.pagarme_auto_withdraw_settings;

CREATE POLICY "Owners view auto withdraw settings"
  ON public.pagarme_auto_withdraw_settings
  FOR SELECT
  TO authenticated
  USING (
    restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    OR has_role(auth.uid(), 'super_admin'::app_role)
  );

CREATE POLICY "Owners update auto withdraw settings"
  ON public.pagarme_auto_withdraw_settings
  FOR UPDATE
  TO authenticated
  USING (restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Owners upsert auto withdraw settings"
  ON public.pagarme_auto_withdraw_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

-- 3. Chargeback evidence storage: remove cross-restaurant admin access
DROP POLICY IF EXISTS "Owners read chargeback evidences" ON storage.objects;
DROP POLICY IF EXISTS "Owners delete chargeback evidences" ON storage.objects;

CREATE POLICY "Owners read chargeback evidences"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'chargeback-evidences'
    AND (
      (split_part(name, '/', 1))::uuid IN (SELECT get_user_restaurant_ids(auth.uid()))
      OR has_role(auth.uid(), 'super_admin'::app_role)
    )
  );

CREATE POLICY "Owners delete chargeback evidences"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'chargeback-evidences'
    AND (
      (split_part(name, '/', 1))::uuid IN (SELECT get_user_restaurant_ids(auth.uid()))
      OR has_role(auth.uid(), 'super_admin'::app_role)
    )
  );
