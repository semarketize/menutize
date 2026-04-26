ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS kitchen_access_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kitchen_access_code text;