
-- Create cash_movement_type enum
DO $$ BEGIN
  CREATE TYPE public.cash_movement_type AS ENUM ('withdrawal', 'deposit');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Create cash_movements table
CREATE TABLE public.cash_movements (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  cash_register_id uuid NOT NULL REFERENCES public.cash_registers(id) ON DELETE CASCADE,
  type public.cash_movement_type NOT NULL,
  amount numeric NOT NULL,
  reason text,
  operator_id uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.cash_movements ENABLE ROW LEVEL SECURITY;

-- RLS: admins can manage movements for their restaurant's cash registers
CREATE POLICY "Admins can manage own cash movements"
ON public.cash_movements FOR ALL TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) AND
  cash_register_id IN (
    SELECT cr.id FROM public.cash_registers cr
    WHERE cr.restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  )
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) AND
  cash_register_id IN (
    SELECT cr.id FROM public.cash_registers cr
    WHERE cr.restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  )
);

CREATE POLICY "Super admins can manage all cash movements"
ON public.cash_movements FOR ALL TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Operators can view and create movements on their own cash registers
CREATE POLICY "Operators can manage own cash movements"
ON public.cash_movements FOR ALL TO authenticated
USING (operator_id = auth.uid())
WITH CHECK (operator_id = auth.uid());
