CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created ON public.orders (restaurant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_phone_created ON public.orders (restaurant_id, customer_phone, created_at DESC) WHERE customer_phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_abandoned_carts_restaurant_created ON public.abandoned_carts (restaurant_id, created_at DESC);