
-- Drop the policies that were already created in the previous migration
DROP POLICY IF EXISTS "Admins can upload own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update own restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete own restaurant assets" ON storage.objects;

-- Recreate with path-based isolation
CREATE POLICY "Admins can upload own restaurant assets"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'restaurant-assets'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
    )
  );

CREATE POLICY "Admins can update own restaurant assets"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'restaurant-assets'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
    )
  );

CREATE POLICY "Admins can delete own restaurant assets"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'restaurant-assets'
    AND (storage.foldername(name))[1] IN (
      SELECT id::text FROM public.restaurants WHERE owner_id = auth.uid()
    )
  );
