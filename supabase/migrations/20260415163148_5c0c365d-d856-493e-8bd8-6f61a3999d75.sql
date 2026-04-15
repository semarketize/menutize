
-- 1. INGREDIENTS (Insumos)
CREATE TABLE public.ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  name text NOT NULL,
  unit text NOT NULL DEFAULT 'kg',
  cost_per_unit numeric NOT NULL DEFAULT 0,
  current_stock numeric NOT NULL DEFAULT 0,
  min_stock numeric NOT NULL DEFAULT 0,
  supplier text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own ingredients"
  ON public.ingredients FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all ingredients"
  ON public.ingredients FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_ingredients_updated_at
  BEFORE UPDATE ON public.ingredients
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. PRODUCT_RECIPES (Fichas Técnicas)
CREATE TABLE public.product_recipes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  ingredient_id uuid NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
  quantity numeric NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'kg',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(product_id, ingredient_id)
);

ALTER TABLE public.product_recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own recipes"
  ON public.product_recipes FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND product_id IN (SELECT id FROM public.products WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND product_id IN (SELECT id FROM public.products WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))));

CREATE POLICY "Super admins can manage all recipes"
  ON public.product_recipes FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- 3. STOCK_PURCHASES (Compras)
CREATE TABLE public.stock_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  ingredient_id uuid NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
  quantity numeric NOT NULL DEFAULT 0,
  unit_cost numeric NOT NULL DEFAULT 0,
  total_cost numeric NOT NULL DEFAULT 0,
  supplier text,
  purchase_date date NOT NULL DEFAULT CURRENT_DATE,
  invoice_number text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.stock_purchases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own purchases"
  ON public.stock_purchases FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all purchases"
  ON public.stock_purchases FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Trigger: auto-update ingredient stock on purchase insert
CREATE OR REPLACE FUNCTION public.update_stock_on_purchase()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.ingredients
  SET current_stock = current_stock + NEW.quantity,
      cost_per_unit = NEW.unit_cost,
      updated_at = now()
  WHERE id = NEW.ingredient_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trigger_update_stock_on_purchase
  AFTER INSERT ON public.stock_purchases
  FOR EACH ROW EXECUTE FUNCTION public.update_stock_on_purchase();
