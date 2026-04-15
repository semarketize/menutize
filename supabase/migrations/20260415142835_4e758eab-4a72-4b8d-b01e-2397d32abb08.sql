
-- Add 'counter' to order_type enum
ALTER TYPE public.order_type ADD VALUE IF NOT EXISTS 'counter';

-- Add payment_details JSONB to orders for split payments
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS payment_details jsonb DEFAULT NULL;

-- Create cash_register_status enum
DO $$ BEGIN
  CREATE TYPE public.cash_register_status AS ENUM ('open', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Create cash_registers table
CREATE TABLE public.cash_registers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id uuid NOT NULL,
  operator_id uuid NOT NULL,
  opened_at timestamp with time zone NOT NULL DEFAULT now(),
  closed_at timestamp with time zone,
  opening_amount numeric NOT NULL DEFAULT 0,
  closing_amount numeric,
  expected_closing_amount numeric,
  notes text,
  status public.cash_register_status NOT NULL DEFAULT 'open',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.cash_registers ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage own cash registers"
ON public.cash_registers FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all cash registers"
ON public.cash_registers FOR ALL TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Operators can view own cash registers"
ON public.cash_registers FOR SELECT TO authenticated
USING (operator_id = auth.uid());

-- Timestamp trigger
CREATE TRIGGER update_cash_registers_updated_at
BEFORE UPDATE ON public.cash_registers
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
