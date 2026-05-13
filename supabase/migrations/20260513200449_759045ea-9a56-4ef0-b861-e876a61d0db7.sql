
-- 1. Helper function to authorize realtime topic subscriptions per tenant
CREATE OR REPLACE FUNCTION public.realtime_user_can_subscribe(_topic text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _uuid_text text;
  _uuid uuid;
BEGIN
  IF _uid IS NULL THEN
    RETURN false;
  END IF;

  IF public.has_role(_uid, 'super_admin'::app_role) THEN
    RETURN true;
  END IF;

  -- Extract first UUID-like substring from the topic
  _uuid_text := substring(_topic from '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}');

  IF _uuid_text IS NULL THEN
    -- Topics without an id (e.g. broadcast lobbies) are denied for non super admins
    RETURN false;
  END IF;

  BEGIN
    _uuid := _uuid_text::uuid;
  EXCEPTION WHEN others THEN
    RETURN false;
  END;

  -- Restaurant owned by the user
  IF EXISTS (SELECT 1 FROM public.restaurants WHERE id = _uuid AND owner_id = _uid) THEN
    RETURN true;
  END IF;

  -- Order belonging to one of the user's restaurants
  IF EXISTS (
    SELECT 1 FROM public.orders o
    WHERE o.id = _uuid
      AND o.restaurant_id IN (SELECT public.get_user_restaurant_ids(_uid))
  ) THEN
    RETURN true;
  END IF;

  -- Support chat session for the user (creator or owner of the restaurant)
  IF EXISTS (
    SELECT 1 FROM public.support_chat_sessions s
    WHERE s.id = _uuid
      AND (s.created_by = _uid OR s.restaurant_id IN (SELECT public.get_user_restaurant_ids(_uid)))
  ) THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

GRANT EXECUTE ON FUNCTION public.realtime_user_can_subscribe(text) TO authenticated;

-- 2. Replace the open realtime subscription policy with a tenant-scoped one
DROP POLICY IF EXISTS "authenticated_can_subscribe_realtime" ON realtime.messages;

CREATE POLICY "authenticated_can_subscribe_realtime"
ON realtime.messages
FOR SELECT
TO authenticated
USING (public.realtime_user_can_subscribe(realtime.topic()));

-- 3. Tighten the public orders INSERT policy: only allow inserts for active restaurants
DROP POLICY IF EXISTS "Public can create orders" ON public.orders;

CREATE POLICY "Public can create orders"
ON public.orders
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'pending'::order_status
  AND EXISTS (
    SELECT 1 FROM public.restaurants r
    WHERE r.id = orders.restaurant_id
      AND r.is_active = true
  )
);
