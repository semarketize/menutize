
-- 1. Fix reviews: validate that order_id exists and belongs to the given restaurant
DROP POLICY IF EXISTS "Public can create reviews" ON public.reviews;
CREATE POLICY "Public can create reviews for real orders"
  ON public.reviews FOR INSERT TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders
      WHERE orders.id = reviews.order_id
        AND orders.restaurant_id = reviews.restaurant_id
        AND orders.status IN ('delivered', 'ready')
    )
  );

-- 2. Revoke SELECT on restaurants from anon, re-grant without waiter_access_code
REVOKE SELECT ON public.restaurants FROM anon;
GRANT SELECT (
  id, name, description, cnpj, logo_url, banner_url, phone, address,
  payment_methods, custom_payment_method, delivery_mode, minimum_order_value,
  delivery_time_min, delivery_time_max, pickup_time_min, pickup_time_max,
  working_hours, manually_closed, is_active, slug, owner_id,
  theme_primary_color, theme_secondary_color, theme_bg_color,
  delivery_zones, total_tables, waiter_access_enabled,
  loyalty_enabled, loyalty_orders_required, loyalty_discount_type, loyalty_discount_value,
  facebook_pixel_id, gtm_id, created_at, updated_at
) ON public.restaurants TO anon;

-- Drop the view created by the failed migration if it exists
DROP VIEW IF EXISTS public.restaurants_public;
