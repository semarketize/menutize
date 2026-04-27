-- 1) Mudar default da coluna platform_fee_percentage para 1.5
ALTER TABLE public.restaurant_payment_settings
  ALTER COLUMN platform_fee_percentage SET DEFAULT 1.5;

-- 2) Backfill: setar 1,5% nos restaurantes Pagar.me aprovados que estão zerados
UPDATE public.restaurant_payment_settings
SET platform_fee_percentage = 1.5,
    updated_at = now()
WHERE provider = 'pagarme'
  AND onboarding_status = 'approved'
  AND COALESCE(platform_fee_percentage, 0) = 0;