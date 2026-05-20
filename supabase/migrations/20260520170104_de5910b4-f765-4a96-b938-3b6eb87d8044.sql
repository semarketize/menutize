-- Scope admin/financial policies to authenticated role only
DROP POLICY IF EXISTS "Owners can update their notifications" ON public.admin_notifications;
DROP POLICY IF EXISTS "Owners can view their notifications" ON public.admin_notifications;
CREATE POLICY "Owners can view their notifications" ON public.admin_notifications
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = admin_notifications.restaurant_id AND r.owner_id = auth.uid()));
CREATE POLICY "Owners can update their notifications" ON public.admin_notifications
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = admin_notifications.restaurant_id AND r.owner_id = auth.uid()));

DROP POLICY IF EXISTS "Owners manage their chargeback evidences" ON public.chargeback_evidences;
CREATE POLICY "Owners manage their chargeback evidences" ON public.chargeback_evidences
  FOR ALL TO authenticated
  USING (restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid())))
  WITH CHECK (restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid())));

DROP POLICY IF EXISTS "Owners read their auto-withdraw runs" ON public.pagarme_auto_withdraw_runs;
DROP POLICY IF EXISTS "super_admin full access auto-withdraw runs" ON public.pagarme_auto_withdraw_runs;
CREATE POLICY "Owners read their auto-withdraw runs" ON public.pagarme_auto_withdraw_runs
  FOR SELECT TO authenticated
  USING (restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid())));
CREATE POLICY "super_admin full access auto-withdraw runs" ON public.pagarme_auto_withdraw_runs
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

DROP POLICY IF EXISTS "Owners view their withdrawals" ON public.pagarme_withdrawals;
CREATE POLICY "Owners view their withdrawals" ON public.pagarme_withdrawals
  FOR SELECT TO authenticated
  USING (restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid())) OR public.has_role(auth.uid(), 'super_admin'::app_role));