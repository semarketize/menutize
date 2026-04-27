-- Protege campos da fila antibanimento do WhatsApp contra alteração por admins comuns.
-- Somente super_admin pode modificar limite diário, janela de envio e intervalo mínimo.
-- O campo whatsapp_queue_paused continua livre (botão de emergência do dono do restaurante).

CREATE OR REPLACE FUNCTION public.protect_whatsapp_queue_settings()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Se for super_admin, permite tudo
  IF public.has_role(auth.uid(), 'super_admin'::app_role) THEN
    RETURN NEW;
  END IF;

  -- Para qualquer outro usuário, bloqueia mudanças nos campos protegidos
  IF NEW.whatsapp_daily_limit IS DISTINCT FROM OLD.whatsapp_daily_limit
     OR NEW.whatsapp_send_window_start IS DISTINCT FROM OLD.whatsapp_send_window_start
     OR NEW.whatsapp_send_window_end IS DISTINCT FROM OLD.whatsapp_send_window_end
     OR NEW.whatsapp_min_interval_seconds IS DISTINCT FROM OLD.whatsapp_min_interval_seconds
  THEN
    RAISE EXCEPTION 'Apenas super administradores podem alterar os limites da fila antibanimento do WhatsApp.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_whatsapp_queue_settings_trigger ON public.restaurants;

CREATE TRIGGER protect_whatsapp_queue_settings_trigger
  BEFORE UPDATE ON public.restaurants
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_whatsapp_queue_settings();