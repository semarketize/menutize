ALTER TABLE public.customer_messages
  ADD COLUMN IF NOT EXISTS media_url text NULL,
  ADD COLUMN IF NOT EXISTS media_type text NULL;