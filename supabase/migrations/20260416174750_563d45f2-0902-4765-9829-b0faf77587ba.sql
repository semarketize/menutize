CREATE OR REPLACE FUNCTION public.search_orders_by_phone_digits(
  _restaurant_id uuid,
  _digits text
)
RETURNS TABLE (
  id uuid,
  order_number integer,
  status order_status,
  total_amount numeric,
  created_at timestamptz,
  order_type order_type
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id, order_number, status, total_amount, created_at, order_type
  FROM public.orders
  WHERE restaurant_id = _restaurant_id
    AND customer_phone IS NOT NULL
    AND regexp_replace(customer_phone, '\D', '', 'g') = _digits
  ORDER BY created_at DESC
  LIMIT 50;
$$;