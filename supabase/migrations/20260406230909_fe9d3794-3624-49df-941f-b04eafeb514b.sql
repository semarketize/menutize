
-- Reviews table
CREATE TABLE public.reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  order_id uuid NOT NULL,
  customer_name text,
  customer_phone text,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can create reviews" ON public.reviews
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Public can view reviews" ON public.reviews
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins can manage own reviews" ON public.reviews
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin') AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all reviews" ON public.reviews
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'))
  WITH CHECK (has_role(auth.uid(), 'super_admin'));

-- Theme columns on restaurants
ALTER TABLE public.restaurants
  ADD COLUMN theme_primary_color text DEFAULT '#ea580c',
  ADD COLUMN theme_secondary_color text DEFAULT '#fb923c',
  ADD COLUMN theme_bg_color text DEFAULT '#fff7ed';

-- Loyalty config columns on restaurants
ALTER TABLE public.restaurants
  ADD COLUMN loyalty_enabled boolean DEFAULT false,
  ADD COLUMN loyalty_orders_required integer DEFAULT 10,
  ADD COLUMN loyalty_discount_type text DEFAULT 'percentage',
  ADD COLUMN loyalty_discount_value numeric DEFAULT 10;

-- Loyalty progress table
CREATE TABLE public.loyalty_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  customer_phone text NOT NULL,
  orders_count integer NOT NULL DEFAULT 0,
  last_reward_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, customer_phone)
);

ALTER TABLE public.loyalty_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view own loyalty" ON public.loyalty_progress
  FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Public can upsert loyalty" ON public.loyalty_progress
  FOR INSERT TO anon, authenticated WITH CHECK (true);

CREATE POLICY "Admins can manage own loyalty" ON public.loyalty_progress
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin') AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all loyalty" ON public.loyalty_progress
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'))
  WITH CHECK (has_role(auth.uid(), 'super_admin'));

-- Function to increment loyalty on order creation
CREATE OR REPLACE FUNCTION public.increment_loyalty(_restaurant_id uuid, _customer_phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _progress record;
  _restaurant record;
  _new_count integer;
  _earned boolean := false;
BEGIN
  SELECT loyalty_enabled, loyalty_orders_required, loyalty_discount_type, loyalty_discount_value
  INTO _restaurant FROM public.restaurants WHERE id = _restaurant_id;

  IF NOT _restaurant.loyalty_enabled THEN
    RETURN jsonb_build_object('enrolled', false);
  END IF;

  INSERT INTO public.loyalty_progress (restaurant_id, customer_phone, orders_count)
  VALUES (_restaurant_id, _customer_phone, 1)
  ON CONFLICT (restaurant_id, customer_phone)
  DO UPDATE SET orders_count = loyalty_progress.orders_count + 1, updated_at = now()
  RETURNING orders_count INTO _new_count;

  IF _new_count >= _restaurant.loyalty_orders_required THEN
    UPDATE public.loyalty_progress
    SET orders_count = 0, last_reward_at = now(), updated_at = now()
    WHERE restaurant_id = _restaurant_id AND customer_phone = _customer_phone;
    _earned := true;
  END IF;

  RETURN jsonb_build_object(
    'enrolled', true,
    'orders_count', CASE WHEN _earned THEN 0 ELSE _new_count END,
    'orders_required', _restaurant.loyalty_orders_required,
    'earned_reward', _earned,
    'discount_type', _restaurant.loyalty_discount_type,
    'discount_value', _restaurant.loyalty_discount_value
  );
END;
$$;

-- Function to check loyalty progress
CREATE OR REPLACE FUNCTION public.check_loyalty(_restaurant_id uuid, _customer_phone text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _progress record;
  _restaurant record;
BEGIN
  SELECT loyalty_enabled, loyalty_orders_required, loyalty_discount_type, loyalty_discount_value
  INTO _restaurant FROM public.restaurants WHERE id = _restaurant_id;

  IF NOT _restaurant.loyalty_enabled THEN
    RETURN jsonb_build_object('enabled', false);
  END IF;

  SELECT * INTO _progress FROM public.loyalty_progress
  WHERE restaurant_id = _restaurant_id AND customer_phone = _customer_phone;

  RETURN jsonb_build_object(
    'enabled', true,
    'orders_count', COALESCE(_progress.orders_count, 0),
    'orders_required', _restaurant.loyalty_orders_required,
    'discount_type', _restaurant.loyalty_discount_type,
    'discount_value', _restaurant.loyalty_discount_value
  );
END;
$$;
