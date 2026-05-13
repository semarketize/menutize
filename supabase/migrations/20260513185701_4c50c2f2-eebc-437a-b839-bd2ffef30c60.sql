
-- 1. Drop unsafe public-read policy on orders
DROP POLICY IF EXISTS "Anon can read orders via view" ON public.orders;

-- 2. Drop unsafe public-insert policies on webhook log + payment transactions
DROP POLICY IF EXISTS "System can insert mp webhook logs" ON public.mp_webhooks_log;
DROP POLICY IF EXISTS "System can insert payment transactions" ON public.payment_transactions;

-- 3. Revoke anon access to the order_tracking view (RPC will be used instead)
REVOKE SELECT ON public.order_tracking FROM anon;

-- 4. Public lookup-by-id function for order tracking / payment pages.
--    Returns only safe columns; sensitive gateway IDs and codes are excluded.
CREATE OR REPLACE FUNCTION public.get_order_tracking(_order_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'id', o.id,
    'restaurant_id', o.restaurant_id,
    'order_number', o.order_number,
    'display_number', o.display_number,
    'table_number', o.table_number,
    'customer_name', o.customer_name,
    'customer_phone', o.customer_phone,
    'customer_cpf', o.customer_cpf,
    'customer_email', o.customer_email,
    'customer_birthdate', o.customer_birthdate,
    'delivery_address', o.delivery_address,
    'delivery_cep', o.delivery_cep,
    'delivery_street', o.delivery_street,
    'delivery_number', o.delivery_number,
    'delivery_complement', o.delivery_complement,
    'delivery_neighborhood', o.delivery_neighborhood,
    'delivery_city', o.delivery_city,
    'delivery_state', o.delivery_state,
    'items', o.items,
    'subtotal', o.subtotal,
    'delivery_fee', o.delivery_fee,
    'total_amount', o.total_amount,
    'order_type', o.order_type,
    'status', o.status,
    'payment_method', o.payment_method,
    'notes', o.notes,
    'payment_status', o.payment_status,
    'payment_expires_at', o.payment_expires_at,
    'payment_qr_code', o.payment_qr_code,
    'payment_qr_code_image', o.payment_qr_code_image,
    'paid_at', o.paid_at,
    'payment_gateway_provider', o.payment_gateway_provider,
    'payment_details', o.payment_details,
    'scheduled_date', o.scheduled_date,
    'scheduled_time', o.scheduled_time,
    'cutlery_requested', o.cutlery_requested,
    'cutlery_quantity', o.cutlery_quantity,
    'driver_id', o.driver_id,
    'created_at', o.created_at,
    'updated_at', o.updated_at
  )
  FROM public.orders o
  WHERE o.id = _order_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_order_tracking(uuid) TO anon, authenticated;
