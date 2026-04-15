
-- Create customer_campaigns table
CREATE TABLE public.customer_campaigns (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'custom',
  message_template TEXT,
  coupon_id UUID,
  target_segment JSONB DEFAULT '{}'::jsonb,
  sent_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_campaigns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own campaigns"
  ON public.customer_campaigns FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all campaigns"
  ON public.customer_campaigns FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_customer_campaigns_updated_at
  BEFORE UPDATE ON public.customer_campaigns
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Create customer_campaign_logs table
CREATE TABLE public.customer_campaign_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES public.customer_campaigns(id) ON DELETE CASCADE,
  customer_phone TEXT NOT NULL,
  customer_name TEXT,
  sent_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  coupon_code TEXT
);

ALTER TABLE public.customer_campaign_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own campaign logs"
  ON public.customer_campaign_logs FOR ALL
  TO authenticated
  USING (campaign_id IN (SELECT id FROM public.customer_campaigns WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))) AND has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (campaign_id IN (SELECT id FROM public.customer_campaigns WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))) AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Super admins can manage all campaign logs"
  ON public.customer_campaign_logs FOR ALL
  TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));
