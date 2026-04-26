CREATE POLICY "Admins enqueue own messages"
  ON public.whatsapp_send_queue
  FOR INSERT
  TO authenticated
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role)
    AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    AND message_type IN ('campaign', 'automation')
    AND status = 'queued'
  );