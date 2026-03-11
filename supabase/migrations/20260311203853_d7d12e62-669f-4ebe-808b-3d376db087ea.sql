
-- Add super_admin access to all tables via RLS policies

-- restaurants: super_admin can do everything
CREATE POLICY "Super admins can do everything with restaurants"
ON public.restaurants FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- categories: super_admin can do everything
CREATE POLICY "Super admins can do everything with categories"
ON public.categories FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- products: super_admin can do everything
CREATE POLICY "Super admins can do everything with products"
ON public.products FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- orders: super_admin can do everything
CREATE POLICY "Super admins can do everything with orders"
ON public.orders FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));

-- profiles: super_admin can view all profiles
CREATE POLICY "Super admins can view all profiles"
ON public.profiles FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'));

-- user_roles: super_admin can manage all roles
CREATE POLICY "Super admins can manage all roles"
ON public.user_roles FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
