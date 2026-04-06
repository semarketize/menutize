
CREATE OR REPLACE FUNCTION public.add_items_to_table_order(
  _order_id uuid,
  _new_items jsonb,
  _new_subtotal numeric,
  _new_total numeric,
  _customer_name text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.orders
  SET 
    items = items || _new_items,
    subtotal = _new_subtotal,
    total_amount = _new_total,
    customer_name = COALESCE(_customer_name, customer_name),
    updated_at = now()
  WHERE id = _order_id
    AND order_type = 'dine_in'
    AND status IN ('pending', 'confirmed', 'preparing', 'ready');
END;
$$;
