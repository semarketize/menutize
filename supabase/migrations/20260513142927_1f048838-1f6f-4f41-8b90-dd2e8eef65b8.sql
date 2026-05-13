
-- Grant column-level SELECT to anon on the safe columns referenced by the
-- order_tracking view (and used by realtime postgres_changes filters).
GRANT SELECT (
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
) ON public.orders TO anon;

-- Same for restaurants_public columns.
GRANT SELECT (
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
) ON public.restaurants TO anon;
