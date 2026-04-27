ALTER TABLE public.campaign_automations
  ADD COLUMN IF NOT EXISTS image_url text,
  ADD COLUMN IF NOT EXISTS image_caption text;