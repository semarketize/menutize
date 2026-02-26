
-- Drop all existing RESTRICTIVE policies and recreate as PERMISSIVE

-- categories
DROP POLICY IF EXISTS "Admins can do everything with categories" ON public.categories;
DROP POLICY IF EXISTS "Public can view active categories" ON public.categories;

CREATE POLICY "Admins can do everything with categories"
ON public.categories FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public can view active categories"
ON public.categories FOR SELECT TO anon, authenticated
USING (is_active = true);

-- products
DROP POLICY IF EXISTS "Admins can do everything with products" ON public.products;
DROP POLICY IF EXISTS "Public can view active products" ON public.products;

CREATE POLICY "Admins can do everything with products"
ON public.products FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public can view active products"
ON public.products FOR SELECT TO anon, authenticated
USING (is_active = true);

-- restaurants
DROP POLICY IF EXISTS "Admins can do everything with restaurants" ON public.restaurants;
DROP POLICY IF EXISTS "Public can view active restaurants" ON public.restaurants;

CREATE POLICY "Admins can do everything with restaurants"
ON public.restaurants FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public can view active restaurants"
ON public.restaurants FOR SELECT TO anon, authenticated
USING (is_active = true);

-- orders
DROP POLICY IF EXISTS "Admins can do everything with orders" ON public.orders;
DROP POLICY IF EXISTS "Public can create orders with pending status" ON public.orders;
DROP POLICY IF EXISTS "Public can view own orders" ON public.orders;

CREATE POLICY "Admins can do everything with orders"
ON public.orders FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Public can create orders"
ON public.orders FOR INSERT TO anon, authenticated
WITH CHECK (status = 'pending'::order_status);

CREATE POLICY "Public can view orders"
ON public.orders FOR SELECT TO anon, authenticated
USING (true);

-- profiles
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;

CREATE POLICY "Users can view own profile"
ON public.profiles FOR SELECT TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile"
ON public.profiles FOR INSERT TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile"
ON public.profiles FOR UPDATE TO authenticated
USING (auth.uid() = user_id);

-- user_roles (keep restrictive for security, but make it permissive syntax)
DROP POLICY IF EXISTS "Users can view own roles" ON public.user_roles;

CREATE POLICY "Users can view own roles"
ON public.user_roles FOR SELECT TO authenticated
USING (auth.uid() = user_id);
