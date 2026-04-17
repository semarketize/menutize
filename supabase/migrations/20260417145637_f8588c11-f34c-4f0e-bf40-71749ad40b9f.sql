CREATE TABLE public.menu_banner_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  banner_id uuid NOT NULL,
  restaurant_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_menu_banner_clicks_banner_id ON public.menu_banner_clicks(banner_id);
CREATE INDEX idx_menu_banner_clicks_restaurant_id ON public.menu_banner_clicks(restaurant_id);

ALTER TABLE public.menu_banner_clicks ENABLE ROW LEVEL SECURITY;

-- Anyone (public menu visitor) can register a click
CREATE POLICY "Public can register banner clicks"
ON public.menu_banner_clicks
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Admins can view click stats for their own restaurants
CREATE POLICY "Admins can view own banner clicks"
ON public.menu_banner_clicks
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

-- Super admins can manage all clicks
CREATE POLICY "Super admins can manage all banner clicks"
ON public.menu_banner_clicks
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));