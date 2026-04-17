-- Tabela de banners promocionais do cardápio
CREATE TABLE public.menu_banners (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  restaurant_id UUID NOT NULL,
  image_url TEXT NOT NULL,
  link_url TEXT,
  title TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Índice de leitura pública
CREATE INDEX idx_menu_banners_restaurant_active 
  ON public.menu_banners(restaurant_id, is_active, order_index);

-- RLS
ALTER TABLE public.menu_banners ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own banners"
ON public.menu_banners
FOR ALL
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role) 
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role) 
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

CREATE POLICY "Public can view active banners"
ON public.menu_banners
FOR SELECT
TO anon, authenticated
USING (is_active = true);

CREATE POLICY "Super admins can manage all banners"
ON public.menu_banners
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Trigger updated_at
CREATE TRIGGER update_menu_banners_updated_at
BEFORE UPDATE ON public.menu_banners
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Função de validação: máximo 5 banners ativos por restaurante
CREATE OR REPLACE FUNCTION public.enforce_active_banners_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  active_count INTEGER;
BEGIN
  -- Só valida quando o novo registro está ativo
  IF NEW.is_active = true THEN
    SELECT COUNT(*) INTO active_count
    FROM public.menu_banners
    WHERE restaurant_id = NEW.restaurant_id
      AND is_active = true
      AND id <> NEW.id;

    IF active_count >= 5 THEN
      RAISE EXCEPTION 'Limite de 5 banners ativos por restaurante atingido. Desative outro banner antes de ativar este.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER enforce_active_banners_limit_trigger
BEFORE INSERT OR UPDATE ON public.menu_banners
FOR EACH ROW
EXECUTE FUNCTION public.enforce_active_banners_limit();