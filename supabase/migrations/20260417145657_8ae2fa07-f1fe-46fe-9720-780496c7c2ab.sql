CREATE OR REPLACE FUNCTION public.validate_banner_click()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  banner_restaurant uuid;
BEGIN
  SELECT restaurant_id INTO banner_restaurant
  FROM public.menu_banners
  WHERE id = NEW.banner_id;

  IF banner_restaurant IS NULL THEN
    RAISE EXCEPTION 'Banner % não existe', NEW.banner_id USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF banner_restaurant <> NEW.restaurant_id THEN
    RAISE EXCEPTION 'restaurant_id não corresponde ao dono do banner' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_banner_click
  BEFORE INSERT ON public.menu_banner_clicks
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_banner_click();