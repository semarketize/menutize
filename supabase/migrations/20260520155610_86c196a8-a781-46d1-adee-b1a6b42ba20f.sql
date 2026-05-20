ALTER TABLE public.restaurants ADD COLUMN IF NOT EXISTS public_base_url text;

COMMENT ON COLUMN public.restaurants.public_base_url IS
  'URL pública preferida do restaurante (ex: https://menutize.minhavitrinedigital.com.br). Usada para montar links em notificações server-side. Quando NULL, usa o domínio Lovable publicado.';