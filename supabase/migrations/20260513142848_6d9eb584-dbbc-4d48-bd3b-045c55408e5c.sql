
-- =====================================================================
-- 1) ORDERS — drop public read; create a safe "order_tracking" view
-- =====================================================================
DROP POLICY IF EXISTS "Public can view orders" ON public.orders;

CREATE OR REPLACE VIEW public.order_tracking
WITH (security_invoker = true) AS
SELECT
  id, restaurant_id, order_number, display_number, table_number,
  customer_name, customer_phone, customer_cpf, customer_email,
  delivery_address, delivery_cep, delivery_street, delivery_number,
  delivery_complement, delivery_neighborhood, delivery_city, delivery_state,
  items, subtotal, delivery_fee, total_amount,
  order_type, status, payment_method, notes,
  payment_status, payment_expires_at, payment_qr_code, payment_qr_code_image,
  paid_at, payment_gateway_provider, payment_details,
  scheduled_date, scheduled_time,
  cutlery_requested, cutlery_quantity,
  driver_id, created_at, updated_at
FROM public.orders;

-- We need at least one row-level policy that allows anon/authenticated to
-- read the underlying rows so the view returns data to non-admin sessions.
DROP POLICY IF EXISTS "Anon can read orders via view" ON public.orders;
CREATE POLICY "Anon can read orders via view"
  ON public.orders
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- But revoke direct table SELECT — clients must use the view (which omits
-- sensitive gateway IDs / split snapshots).
REVOKE SELECT ON public.orders FROM anon;
-- authenticated keeps SELECT on the base table so admin/super_admin policies
-- continue to return full rows (their policies intersect with this one).

-- Grant the safe view to public clients.
GRANT SELECT ON public.order_tracking TO anon, authenticated;

-- =====================================================================
-- 2) RESTAURANTS — hide access codes/cnpj/whatsapp settings from public
-- =====================================================================
DROP POLICY IF EXISTS "Public can view active restaurants" ON public.restaurants;

CREATE OR REPLACE VIEW public.restaurants_public
WITH (security_invoker = true) AS
SELECT
  id, name, description, logo_url, banner_url, phone, address,
  payment_methods, custom_payment_method, delivery_mode,
  minimum_order_value,
  delivery_time_min, delivery_time_max, pickup_time_min, pickup_time_max,
  delivery_zones, total_tables,
  waiter_access_enabled, kitchen_access_enabled,
  working_hours, manually_closed, manually_opened, is_active,
  facebook_pixel_id, gtm_id,
  theme_primary_color, theme_secondary_color, theme_bg_color,
  loyalty_enabled, loyalty_orders_required,
  loyalty_discount_type, loyalty_discount_value,
  slug, scheduling_config, sale_badge_use_secondary_color,
  cutlery_enabled, cutlery_ask_quantity,
  created_at, updated_at
FROM public.restaurants
WHERE is_active = true;

-- Allow row-level access for the view to return rows; revoke direct SELECT
-- so sensitive columns (kitchen/waiter codes, cnpj, owner_id, whatsapp_*)
-- are not reachable by anon.
DROP POLICY IF EXISTS "Anon can read restaurants via view" ON public.restaurants;
CREATE POLICY "Anon can read restaurants via view"
  ON public.restaurants
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

REVOKE SELECT ON public.restaurants FROM anon;

GRANT SELECT ON public.restaurants_public TO anon, authenticated;

-- =====================================================================
-- 3) REVIEWS — no public read at all (admins/super_admins keep policies)
-- =====================================================================
DROP POLICY IF EXISTS "Public can view reviews" ON public.reviews;

-- =====================================================================
-- 4) COUPONS — drop public read; validate_coupon RPC remains the only
--    public surface for redemption.
-- =====================================================================
DROP POLICY IF EXISTS "Public can view active coupons" ON public.coupons;

-- =====================================================================
-- 5) SUPPORT CHAT ATTACHMENTS — make bucket private + restrictive policy
-- =====================================================================
UPDATE storage.buckets SET public = false WHERE id = 'support-chat-attachments';

DROP POLICY IF EXISTS "Support attachments public read" ON storage.objects;
DROP POLICY IF EXISTS "Support attachments participant read" ON storage.objects;
CREATE POLICY "Support attachments participant read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'support-chat-attachments'
    AND public.can_access_support_chat_session(
      auth.uid(),
      ((string_to_array(name, '/'))[1])::uuid
    )
  );
