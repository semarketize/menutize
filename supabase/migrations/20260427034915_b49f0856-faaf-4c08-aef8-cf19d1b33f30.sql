-- 1) Subir o default do limite diário para 150 (afeta apenas novos restaurantes)
ALTER TABLE public.restaurants
  ALTER COLUMN whatsapp_daily_limit SET DEFAULT 150;

-- 2) Novo teto máximo que o super-admin pode liberar por restaurante
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS whatsapp_daily_limit_max integer NOT NULL DEFAULT 300;

-- 3) Atualizar a função-trigger que protege os campos sensíveis
--    para incluir whatsapp_daily_limit_max na lista de campos só-super-admin.
CREATE OR REPLACE FUNCTION public.protect_whatsapp_queue_settings()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RETURN NEW;
  END IF;

  IF NEW.whatsapp_daily_limit IS DISTINCT FROM OLD.whatsapp_daily_limit
     OR NEW.whatsapp_daily_limit_max IS DISTINCT FROM OLD.whatsapp_daily_limit_max
     OR NEW.whatsapp_send_window_start IS DISTINCT FROM OLD.whatsapp_send_window_start
     OR NEW.whatsapp_send_window_end IS DISTINCT FROM OLD.whatsapp_send_window_end
     OR NEW.whatsapp_min_interval_seconds IS DISTINCT FROM OLD.whatsapp_min_interval_seconds
  THEN
    RAISE EXCEPTION 'Apenas super administradores podem alterar os limites da fila antibanimento do WhatsApp.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$function$;
