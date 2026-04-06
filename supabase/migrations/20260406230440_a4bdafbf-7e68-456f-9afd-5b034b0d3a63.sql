
CREATE TABLE public.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  code text NOT NULL,
  discount_type text NOT NULL DEFAULT 'percentage' CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value numeric NOT NULL DEFAULT 0,
  min_order_value numeric DEFAULT 0,
  max_uses integer DEFAULT NULL,
  used_count integer NOT NULL DEFAULT 0,
  expires_at timestamp with time zone DEFAULT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX coupons_restaurant_code_idx ON public.coupons (restaurant_id, UPPER(code));

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own coupons" ON public.coupons
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin') AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all coupons" ON public.coupons
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'))
  WITH CHECK (has_role(auth.uid(), 'super_admin'));

CREATE POLICY "Public can view active coupons" ON public.coupons
  FOR SELECT TO anon, authenticated
  USING (is_active = true);

CREATE OR REPLACE FUNCTION public.validate_coupon(
  _restaurant_id uuid,
  _code text,
  _order_subtotal numeric
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _coupon record;
  _discount numeric;
BEGIN
  SELECT * INTO _coupon FROM public.coupons
  WHERE restaurant_id = _restaurant_id
    AND UPPER(code) = UPPER(_code)
    AND is_active = true;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Cupom não encontrado');
  END IF;

  IF _coupon.expires_at IS NOT NULL AND _coupon.expires_at < now() THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Cupom expirado');
  END IF;

  IF _coupon.max_uses IS NOT NULL AND _coupon.used_count >= _coupon.max_uses THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Cupom esgotado');
  END IF;

  IF _coupon.min_order_value IS NOT NULL AND _order_subtotal < _coupon.min_order_value THEN
    RETURN jsonb_build_object('valid', false, 'error', 'Pedido mínimo de R$ ' || _coupon.min_order_value::text);
  END IF;

  IF _coupon.discount_type = 'percentage' THEN
    _discount := ROUND(_order_subtotal * _coupon.discount_value / 100, 2);
  ELSE
    _discount := LEAST(_coupon.discount_value, _order_subtotal);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'coupon_id', _coupon.id,
    'discount', _discount,
    'discount_type', _coupon.discount_type,
    'discount_value', _coupon.discount_value
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.use_coupon(_coupon_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.coupons SET used_count = used_count + 1, updated_at = now() WHERE id = _coupon_id;
END;
$$;
