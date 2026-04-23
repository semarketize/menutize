CREATE OR REPLACE VIEW public.restaurant_payment_public AS
SELECT
  restaurant_id,
  provider,
  payment_online_enabled,
  pix_enabled,
  card_enabled,
  card_installments_enabled,
  card_installments_max,
  fallback_to_offline,
  onboarding_status,
  approved_at,
  updated_at
FROM public.restaurant_payment_settings;

GRANT SELECT ON public.restaurant_payment_public TO anon, authenticated;