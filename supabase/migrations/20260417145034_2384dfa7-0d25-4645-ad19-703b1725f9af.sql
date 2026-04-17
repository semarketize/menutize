ALTER TABLE public.menu_banners ADD COLUMN product_id uuid NULL;
CREATE INDEX IF NOT EXISTS idx_menu_banners_product_id ON public.menu_banners(product_id);