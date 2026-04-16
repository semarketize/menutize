
-- Add out_for_delivery to order_status enum
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'out_for_delivery' AFTER 'ready';

-- Create delivery_drivers table
CREATE TABLE public.delivery_drivers (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  vehicle_type TEXT DEFAULT 'moto',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.delivery_drivers ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage own drivers"
ON public.delivery_drivers
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all drivers"
ON public.delivery_drivers
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Timestamp trigger
CREATE TRIGGER update_delivery_drivers_updated_at
BEFORE UPDATE ON public.delivery_drivers
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Add driver_id to orders
ALTER TABLE public.orders ADD COLUMN driver_id UUID REFERENCES public.delivery_drivers(id);
