CREATE OR REPLACE FUNCTION public.can_manage_restaurant_asset(_path text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _parts text[];
BEGIN
  IF auth.uid() IS NULL OR _path IS NULL OR _path = '' THEN
    RETURN false;
  END IF;

  _parts := string_to_array(_path, '/');

  IF coalesce(array_length(_parts, 1), 0) < 2 THEN
    RETURN false;
  END IF;

  IF _parts[1] = 'temp' AND _parts[2] = auth.uid()::text THEN
    RETURN true;
  END IF;

  IF _parts[1] = 'users' AND _parts[2] = auth.uid()::text THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.restaurants r
    WHERE r.id::text = _parts[1]
      AND r.owner_id = auth.uid()
  );
END;
$$;

DROP POLICY IF EXISTS "Admins can upload own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete own restaurant assets" ON storage.objects;

CREATE POLICY "Admins can upload own restaurant assets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
);

CREATE POLICY "Admins can update own restaurant assets"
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

CREATE POLICY "Admins can delete own restaurant assets"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND public.can_manage_restaurant_asset(name)
);