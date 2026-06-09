-- Fix 1: realtime_user_can_subscribe — parse topic by ':' delimiter and validate UUID at expected position
CREATE OR REPLACE FUNCTION public.realtime_user_can_subscribe(_topic text)
RETURNS boolean
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _parts text[];
  _uuid_text text;
  _uuid uuid;
  _uuid_re text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
BEGIN
  IF _uid IS NULL THEN
    RETURN false;
  END IF;

  IF public.has_role(_uid, 'super_admin'::app_role) THEN
    RETURN true;
  END IF;

  -- Topic convention used by app code: "<prefix>:<uuid>" or "<prefix>-<uuid>".
  -- Split by ':' first, then '-' as fallback, and take the LAST segment as the resource id.
  _parts := string_to_array(_topic, ':');
  IF array_length(_parts, 1) >= 2 THEN
    _uuid_text := _parts[array_length(_parts, 1)];
  ELSE
    -- Fallback for "prefix-<uuid>" topics: take the trailing UUID (last 36 chars if it matches)
    IF length(_topic) >= 36 THEN
      _uuid_text := right(_topic, 36);
    ELSE
      _uuid_text := NULL;
    END IF;
  END IF;

  IF _uuid_text IS NULL OR _uuid_text !~ _uuid_re THEN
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
$function$;

-- Fix 2: admin_notifications policies — align with get_user_restaurant_ids + has_role guard
DROP POLICY IF EXISTS "Owners can view their notifications" ON public.admin_notifications;
DROP POLICY IF EXISTS "Owners can update their notifications" ON public.admin_notifications;

CREATE POLICY "Admins view their notifications"
  ON public.admin_notifications
  FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR (
      public.has_role(auth.uid(), 'admin'::app_role)
      AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Admins update their notifications"
  ON public.admin_notifications
  FOR UPDATE
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR (
      public.has_role(auth.uid(), 'admin'::app_role)
      AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR (
      public.has_role(auth.uid(), 'admin'::app_role)
      AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
    )
  );

-- Fix 3: explicit deny INSERT/UPDATE/DELETE on pagarme_withdrawals for authenticated role
-- (service_role bypasses RLS; super_admin writes go through edge functions)
CREATE POLICY "Deny direct writes on withdrawals"
  ON public.pagarme_withdrawals
  AS RESTRICTIVE
  FOR ALL
  TO authenticated
  USING (false)
  WITH CHECK (false);

-- The existing SELECT policy is PERMISSIVE; a RESTRICTIVE policy combined with FOR ALL would block reads too.
-- Replace with separate restrictive policies that only target write commands.
DROP POLICY IF EXISTS "Deny direct writes on withdrawals" ON public.pagarme_withdrawals;

CREATE POLICY "Deny direct insert on withdrawals"
  ON public.pagarme_withdrawals
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (false);

CREATE POLICY "Deny direct update on withdrawals"
  ON public.pagarme_withdrawals
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
  USING (false)
  WITH CHECK (false);

CREATE POLICY "Deny direct delete on withdrawals"
  ON public.pagarme_withdrawals
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
  USING (false);
