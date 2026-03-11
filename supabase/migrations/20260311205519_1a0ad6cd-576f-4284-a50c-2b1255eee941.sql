
-- Create trigger function to decrement stock on order insert
CREATE OR REPLACE FUNCTION public.decrement_stock_on_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  item jsonb;
  product_id uuid;
  qty integer;
BEGIN
  -- Loop through each item in the order's items JSONB array
  FOR item IN SELECT jsonb_array_elements(NEW.items)
  LOOP
    product_id := (item->>'product_id')::uuid;
    qty := (item->>'quantity')::integer;
    
    -- Only decrement if product has stock_enabled = true
    UPDATE public.products
    SET stock_quantity = GREATEST(stock_quantity - qty, 0)
    WHERE id = product_id
      AND stock_enabled = true
      AND stock_quantity IS NOT NULL;
  END LOOP;
  
  RETURN NEW;
END;
$$;

-- Create trigger on orders table
CREATE TRIGGER trg_decrement_stock_on_order
AFTER INSERT ON public.orders
FOR EACH ROW
EXECUTE FUNCTION public.decrement_stock_on_order();
