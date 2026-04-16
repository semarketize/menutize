
-- Create campaign_automations table
CREATE TABLE public.campaign_automations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL,
  name TEXT NOT NULL,
  trigger_type TEXT NOT NULL DEFAULT 'inactive_days',
  trigger_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  message_template TEXT,
  coupon_id UUID,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.campaign_automations ENABLE ROW LEVEL SECURITY;

-- RLS policies
CREATE POLICY "Admins can manage own automations"
ON public.campaign_automations
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

CREATE POLICY "Super admins can manage all automations"
ON public.campaign_automations
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_campaign_automations_updated_at
BEFORE UPDATE ON public.campaign_automations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
