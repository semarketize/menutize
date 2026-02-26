
-- Fix RLS policies: change RESTRICTIVE to PERMISSIVE for public read access

-- categories
DROP POLICY "Public can view active categories" ON public.categories;
CREATE POLICY "Public can view active categories" ON public.categories
  FOR SELECT USING (is_active = true);

DROP POLICY "Admins can do everything with categories" ON public.categories;
CREATE POLICY "Admins can do everything with categories" ON public.categories
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- products
DROP POLICY "Public can view active products" ON public.products;
CREATE POLICY "Public can view active products" ON public.products
  FOR SELECT USING (is_active = true);

DROP POLICY "Admins can do everything with products" ON public.products;
CREATE POLICY "Admins can do everything with products" ON public.products
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- restaurants
DROP POLICY "Public can view active restaurants" ON public.restaurants;
CREATE POLICY "Public can view active restaurants" ON public.restaurants
  FOR SELECT USING (is_active = true);

DROP POLICY "Admins can do everything with restaurants" ON public.restaurants;
CREATE POLICY "Admins can do everything with restaurants" ON public.restaurants
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- orders
DROP POLICY "Public can view own orders" ON public.orders;
CREATE POLICY "Public can view own orders" ON public.orders
  FOR SELECT USING (true);

DROP POLICY "Public can create orders with pending status" ON public.orders;
CREATE POLICY "Public can create orders with pending status" ON public.orders
  FOR INSERT WITH CHECK (status = 'pending'::order_status);

DROP POLICY "Admins can do everything with orders" ON public.orders;
CREATE POLICY "Admins can do everything with orders" ON public.orders
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'));
