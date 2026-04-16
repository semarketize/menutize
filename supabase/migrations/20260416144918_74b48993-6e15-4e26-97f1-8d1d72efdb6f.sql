
-- 1. Order Scheduling: add columns to orders and config to restaurants
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS scheduled_date date;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS scheduled_time text;

ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS scheduling_config jsonb DEFAULT '{"enabled":false,"min_advance_hours":2,"max_advance_days":7,"slot_interval_minutes":30}'::jsonb;

-- 2. Abandoned Carts table
CREATE TABLE public.abandoned_carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  customer_phone text NOT NULL,
  customer_name text,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal numeric NOT NULL DEFAULT 0,
  order_type text,
  recovered boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.abandoned_carts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own abandoned carts" ON public.abandoned_carts
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Public can create abandoned carts" ON public.abandoned_carts
  FOR INSERT TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Super admins can manage all abandoned carts" ON public.abandoned_carts
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- 3. Customer Tabs (Fiado)
CREATE TABLE public.customer_tabs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL,
  customer_phone text NOT NULL,
  customer_name text,
  balance numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(restaurant_id, customer_phone)
);

ALTER TABLE public.customer_tabs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own customer tabs" ON public.customer_tabs
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all customer tabs" ON public.customer_tabs
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Tab transactions
CREATE TABLE public.customer_tab_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tab_id uuid NOT NULL REFERENCES public.customer_tabs(id) ON DELETE CASCADE,
  restaurant_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('charge', 'payment')),
  amount numeric NOT NULL,
  description text,
  order_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_tab_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own tab transactions" ON public.customer_tab_transactions
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Super admins can manage all tab transactions" ON public.customer_tab_transactions
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));
