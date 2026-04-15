
-- Table for storing tags and notes on customers (per restaurant)
CREATE TABLE public.customer_notes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id uuid NOT NULL,
  customer_phone text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (restaurant_id, customer_phone)
);

ALTER TABLE public.customer_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own customer notes"
ON public.customer_notes FOR ALL TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all customer notes"
ON public.customer_notes FOR ALL TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_customer_notes_updated_at
BEFORE UPDATE ON public.customer_notes
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
