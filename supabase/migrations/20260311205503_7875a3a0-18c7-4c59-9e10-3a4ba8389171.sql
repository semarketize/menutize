
-- 1. Create security definer function to get restaurant IDs for a user
CREATE OR REPLACE FUNCTION public.get_user_restaurant_ids(_user_id uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT id FROM public.restaurants WHERE owner_id = _user_id
$$;

-- 2. Drop old admin policies for categories
DROP POLICY IF EXISTS "Admins can do everything with categories" ON public.categories;

-- 3. Create new multi-tenant admin policy for categories
CREATE POLICY "Admins can manage own categories" ON public.categories
FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

-- 4. Drop old admin policies for products
DROP POLICY IF EXISTS "Admins can do everything with products" ON public.products;

-- 5. Create new multi-tenant admin policy for products
CREATE POLICY "Admins can manage own products" ON public.products
FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

-- 6. Drop old admin policies for orders
DROP POLICY IF EXISTS "Admins can do everything with orders" ON public.orders;

-- 7. Create new multi-tenant admin policy for orders
CREATE POLICY "Admins can manage own orders" ON public.orders
FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

-- 8. Drop old admin policy for restaurants and create multi-tenant one
DROP POLICY IF EXISTS "Admins can do everything with restaurants" ON public.restaurants;

CREATE POLICY "Admins can manage own restaurant" ON public.restaurants
FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND owner_id = auth.uid()
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND owner_id = auth.uid()
);
