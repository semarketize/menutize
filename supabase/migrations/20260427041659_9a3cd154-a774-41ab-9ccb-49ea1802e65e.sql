
-- Adiciona display_number: numeração sequencial por restaurante começando em 1
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS display_number integer;

-- Backfill: numera os pedidos existentes por restaurante (ordem por created_at, order_number)
WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (
    PARTITION BY restaurant_id ORDER BY created_at, order_number
  ) AS rn
  FROM public.orders
)
UPDATE public.orders o
SET display_number = ranked.rn
FROM ranked
WHERE o.id = ranked.id
  AND o.display_number IS NULL;

-- Índice para lookup rápido por restaurante + número visual
CREATE UNIQUE INDEX IF NOT EXISTS orders_restaurant_display_number_uniq
  ON public.orders (restaurant_id, display_number);

-- Função: calcula próximo display_number por restaurante (com lock para evitar race)
CREATE OR REPLACE FUNCTION public.set_order_display_number()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.display_number IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Lock por restaurante para garantir numeração contínua sob concorrência
  PERFORM pg_advisory_xact_lock(hashtext('orders_display_number:' || NEW.restaurant_id::text));

  SELECT COALESCE(MAX(display_number), 0) + 1
    INTO NEW.display_number
    FROM public.orders
   WHERE restaurant_id = NEW.restaurant_id;

  RETURN NEW;
END;
$$;

-- Trigger BEFORE INSERT
DROP TRIGGER IF EXISTS trg_orders_set_display_number ON public.orders;
CREATE TRIGGER trg_orders_set_display_number
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.set_order_display_number();
