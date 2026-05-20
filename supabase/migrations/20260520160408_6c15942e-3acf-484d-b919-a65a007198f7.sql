-- 1) whatsapp_webhook_events: restringe INSERT à service role apenas
DROP POLICY IF EXISTS "System can insert WhatsApp webhook events" ON public.whatsapp_webhook_events;

CREATE POLICY "Service role can insert WhatsApp webhook events"
  ON public.whatsapp_webhook_events
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- 2) reviews: remove INSERT público (oracle de existência) e cria RPC SECURITY DEFINER
DROP POLICY IF EXISTS "Public can create reviews for real orders" ON public.reviews;

CREATE OR REPLACE FUNCTION public.submit_public_review(
  _order_id uuid,
  _rating integer,
  _comment text DEFAULT NULL,
  _customer_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _order public.orders%ROWTYPE;
  _existing uuid;
  _new_id uuid;
BEGIN
  IF _rating IS NULL OR _rating < 1 OR _rating > 5 THEN
    RAISE EXCEPTION 'rating inválido' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO _order FROM public.orders WHERE id = _order_id;

  -- Resposta genérica para não vazar existência do pedido
  IF NOT FOUND OR _order.status NOT IN ('delivered'::order_status, 'ready'::order_status) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_eligible');
  END IF;

  -- Uma avaliação por pedido
  SELECT id INTO _existing FROM public.reviews WHERE order_id = _order_id LIMIT 1;
  IF _existing IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_reviewed');
  END IF;

  INSERT INTO public.reviews (order_id, restaurant_id, rating, comment, customer_name)
  VALUES (
    _order_id,
    _order.restaurant_id,
    _rating,
    NULLIF(btrim(_comment), ''),
    NULLIF(btrim(_customer_name), '')
  )
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('ok', true, 'id', _new_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_public_review(uuid, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_review(uuid, integer, text, text) TO anon, authenticated;

-- 3) Storage restaurant-assets: política explícita de leitura pública (bucket já é public)
DROP POLICY IF EXISTS "Public can read restaurant-assets" ON storage.objects;
CREATE POLICY "Public can read restaurant-assets"
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'restaurant-assets');