DROP POLICY IF EXISTS "Admins can upload own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete own restaurant assets" ON storage.objects;

CREATE POLICY "Admins can upload own restaurant assets"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND auth.uid() IS NOT NULL
  AND (
    (storage.foldername(name))[1] IN (
      SELECT r.id::text
      FROM public.restaurants r
      WHERE r.owner_id = auth.uid()
    )
    OR (
      (storage.foldername(name))[1] = 'temp'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
    OR (
      (storage.foldername(name))[1] = 'users'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

CREATE POLICY "Admins can update own restaurant assets"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND auth.uid() IS NOT NULL
  AND (
    (storage.foldername(name))[1] IN (
      SELECT r.id::text
      FROM public.restaurants r
      WHERE r.owner_id = auth.uid()
    )
    OR (
      (storage.foldername(name))[1] = 'temp'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
    OR (
      (storage.foldername(name))[1] = 'users'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
  )
)
WITH CHECK (
  bucket_id = 'restaurant-assets'
  AND auth.uid() IS NOT NULL
  AND (
    (storage.foldername(name))[1] IN (
      SELECT r.id::text
      FROM public.restaurants r
      WHERE r.owner_id = auth.uid()
    )
    OR (
      (storage.foldername(name))[1] = 'temp'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
    OR (
      (storage.foldername(name))[1] = 'users'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);

CREATE POLICY "Admins can delete own restaurant assets"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'restaurant-assets'
  AND auth.uid() IS NOT NULL
  AND (
    (storage.foldername(name))[1] IN (
      SELECT r.id::text
      FROM public.restaurants r
      WHERE r.owner_id = auth.uid()
    )
    OR (
      (storage.foldername(name))[1] = 'temp'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
    OR (
      (storage.foldername(name))[1] = 'users'
      AND (storage.foldername(name))[2] = auth.uid()::text
    )
  )
);