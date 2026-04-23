CREATE OR REPLACE FUNCTION public.can_manage_restaurant_asset_for_user(_user_id uuid, _path text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _parts text[];
  _restaurant_id uuid;
BEGIN
  IF _user_id IS NULL OR _path IS NULL OR btrim(_path) = '' THEN
    RETURN false;
  END IF;

  _parts := string_to_array(trim(both '/' from _path), '/');

  IF coalesce(array_length(_parts, 1), 0) < 3 THEN
    RETURN false;
  END IF;

  IF _parts[1] = 'temp' THEN
    RETURN _parts[2] = _user_id::text;
  END IF;

  IF _parts[1] = 'users' THEN
    RETURN _parts[2] = _user_id::text;
  END IF;

  BEGIN
    _restaurant_id := _parts[1]::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN false;
  END;

  RETURN EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id = _restaurant_id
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

DROP POLICY IF EXISTS "Admins can upload own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can view own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can view managed restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can insert managed restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update managed restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete managed restaurant assets" ON storage.objects;

CREATE POLICY "Authenticated users can view managed restaurant assets"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
);

CREATE POLICY "Authenticated users can insert managed restaurant assets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
);

CREATE POLICY "Authenticated users can update managed restaurant assets"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
)
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
);

CREATE POLICY "Authenticated users can delete managed restaurant assets"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
);