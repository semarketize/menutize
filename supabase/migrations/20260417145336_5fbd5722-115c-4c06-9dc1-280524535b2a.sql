ALTER TABLE public.menu_banners 
  ADD COLUMN starts_at timestamptz NULL,
  ADD COLUMN ends_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_menu_banners_schedule 
  ON public.menu_banners(restaurant_id, is_active, starts_at, ends_at);