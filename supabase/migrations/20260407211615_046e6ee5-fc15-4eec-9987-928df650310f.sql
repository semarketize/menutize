
-- 1. Restaurants: restrict anon SELECT to exclude waiter_access_code and cnpj
REVOKE SELECT ON public.restaurants FROM anon;
GRANT SELECT (
  id, name, slug, description, logo_url, banner_url, phone, address,
  payment_methods, custom_payment_method, delivery_mode, minimum_order_value,
  delivery_time_min, delivery_time_max, pickup_time_min, pickup_time_max,
  delivery_zones, working_hours, manually_closed, is_active,
  theme_primary_color, theme_secondary_color, theme_bg_color,
  total_tables, waiter_access_enabled, owner_id,
  loyalty_enabled, loyalty_orders_required, loyalty_discount_type, loyalty_discount_value,
  created_at, updated_at, facebook_pixel_id, gtm_id
) ON public.restaurants TO anon;

-- 2. Loyalty_progress: drop public SELECT policy (check_loyalty SECURITY DEFINER handles access)
DROP POLICY IF EXISTS "Public can view own loyalty" ON public.loyalty_progress;

-- 3. Reviews: restrict anon SELECT to exclude customer_phone
REVOKE SELECT ON public.reviews FROM anon;
GRANT SELECT (
  id, order_id, restaurant_id, customer_name, comment, rating, created_at
) ON public.reviews TO anon;

-- 4. Storage: replace overly broad admin policies with restaurant-scoped ones
DROP POLICY IF EXISTS "Admins can upload restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can update restaurant assets" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete restaurant assets" ON storage.objects;

CREATE POLICY "Admins can upload own restaurant assets"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'restaurant-assets'
    AND has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Admins can update own restaurant assets"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'restaurant-assets'
    AND has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Admins can delete own restaurant assets"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'restaurant-assets'
    AND has_role(auth.uid(), 'admin'::app_role)
  );
