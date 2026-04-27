-- Coluna detalhada para guardar breakdown de taxas vindas da Pagar.me
ALTER TABLE public.payment_transactions
  ADD COLUMN IF NOT EXISTS provider_fee_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Trigger validador: garante que a porcentagem da plataforma fica entre 0 e 50%.
-- Usamos trigger ao invés de CHECK constraint para permitir mudar o teto no futuro
-- sem precisar de migration estrutural.
CREATE OR REPLACE FUNCTION public.validate_platform_fee()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.platform_fee_percentage IS NULL THEN
    NEW.platform_fee_percentage := 0;
  END IF;

  IF NEW.platform_fee_percentage < 0 OR NEW.platform_fee_percentage > 50 THEN
    RAISE EXCEPTION 'platform_fee_percentage deve estar entre 0 e 50 (recebido: %).', NEW.platform_fee_percentage
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.platform_fee_fixed_amount IS NULL THEN
    NEW.platform_fee_fixed_amount := 0;
  END IF;

  IF NEW.platform_fee_fixed_amount < 0 THEN
    RAISE EXCEPTION 'platform_fee_fixed_amount não pode ser negativo (recebido: %).', NEW.platform_fee_fixed_amount
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS validate_platform_fee_trigger ON public.restaurant_payment_settings;
CREATE TRIGGER validate_platform_fee_trigger
BEFORE INSERT OR UPDATE OF platform_fee_percentage, platform_fee_fixed_amount
ON public.restaurant_payment_settings
FOR EACH ROW
EXECUTE FUNCTION public.validate_platform_fee();