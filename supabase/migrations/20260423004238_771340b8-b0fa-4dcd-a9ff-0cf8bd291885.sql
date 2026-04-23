CREATE OR REPLACE FUNCTION public.can_manage_restaurant_asset_for_user(_user_id uuid, _path text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _parts text[];
BEGIN
  IF _user_id IS NULL OR _path IS NULL OR _path = '' THEN
    RETURN false;
  END IF;

  _parts := string_to_array(_path, '/');

  IF coalesce(array_length(_parts, 1), 0) < 2 THEN
    RETURN false;
  END IF;

  IF _parts[1] = 'temp' AND _parts[2] = _user_id::text THEN
    RETURN true;
  END IF;

  IF _parts[1] = 'users' AND _parts[2] = _user_id::text THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id::text = _parts[1]
      AND r.owner_id = _user_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.can_manage_restaurant_asset(_path text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.can_manage_restaurant_asset_for_user(auth.uid(), _path)
$$;