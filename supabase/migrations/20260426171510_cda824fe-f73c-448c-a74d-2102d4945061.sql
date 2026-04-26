-- 1. Coluna read_at para controle de mensagens não-lidas
ALTER TABLE public.customer_messages
  ADD COLUMN IF NOT EXISTS read_at timestamptz NULL;

-- 2. Índice parcial para contagem rápida de não-lidas
CREATE INDEX IF NOT EXISTS idx_customer_messages_unread
  ON public.customer_messages (restaurant_id, customer_phone)
  WHERE direction = 'inbound' AND read_at IS NULL;

-- 3. Função para marcar conversa como lida em lote
CREATE OR REPLACE FUNCTION public.mark_conversation_read(
  _restaurant_id uuid,
  _phone text
) RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _updated integer;
BEGIN
  IF NOT (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR _restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  UPDATE public.customer_messages
     SET read_at = now()
   WHERE restaurant_id = _restaurant_id
     AND customer_phone = _phone
     AND direction = 'inbound'
     AND read_at IS NULL;

  GET DIAGNOSTICS _updated = ROW_COUNT;
  RETURN _updated;
END;
$$;