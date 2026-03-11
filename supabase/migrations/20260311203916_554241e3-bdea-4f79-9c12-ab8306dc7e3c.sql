
-- Assign super_admin role to semarketize@gmail.com (if user exists)
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'super_admin'::app_role FROM auth.users WHERE email = 'semarketize@gmail.com'
ON CONFLICT (user_id, role) DO NOTHING;
