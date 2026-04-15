
-- Create restaurant_operators table
CREATE TABLE IF NOT EXISTS public.restaurant_operators (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id uuid NOT NULL,
  user_id uuid,
  name text NOT NULL,
  pin_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.restaurant_operators ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own operators"
ON public.restaurant_operators FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all operators"
ON public.restaurant_operators FOR ALL TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_restaurant_operators_updated_at
BEFORE UPDATE ON public.restaurant_operators
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Verify PIN using plpgsql (no pgcrypto dependency, hash done in app layer)
CREATE OR REPLACE FUNCTION public.verify_operator_pin(_operator_id uuid, _pin_hash text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.restaurant_operators
    WHERE id = _operator_id
      AND pin_hash = _pin_hash
      AND is_active = true
  )
$$;
