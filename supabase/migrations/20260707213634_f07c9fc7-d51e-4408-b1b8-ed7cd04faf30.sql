DROP POLICY IF EXISTS "Admins update own pending activation requests" ON public.payment_activation_requests;

CREATE POLICY "Admins update own pending activation requests"
ON public.payment_activation_requests
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  AND status = 'pending'
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  AND status = 'pending'
  AND reviewed_by IS NULL
  AND reviewed_at IS NULL
  AND linked_recipient_id IS NULL
);