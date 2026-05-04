
-- Tabela de tickets de suporte
CREATE TABLE public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL,
  created_by UUID NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'duvida',
  priority TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'open',
  assigned_to UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_tickets_restaurant ON public.support_tickets(restaurant_id);
CREATE INDEX idx_support_tickets_status ON public.support_tickets(status);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view own tickets" ON public.support_tickets
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Admins create own tickets" ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())) AND created_by = auth.uid());

CREATE POLICY "Super admins manage tickets" ON public.support_tickets
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_support_tickets_updated_at
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Mensagens de tickets (thread)
CREATE TABLE public.support_ticket_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id UUID NOT NULL,
  author_role TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_ticket_messages_ticket ON public.support_ticket_messages(ticket_id);

ALTER TABLE public.support_ticket_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view messages of own tickets" ON public.support_ticket_messages
  FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND ticket_id IN (
      SELECT id FROM public.support_tickets
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Admins reply in own tickets" ON public.support_ticket_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role)
    AND author_id = auth.uid()
    AND author_role = 'admin'
    AND ticket_id IN (
      SELECT id FROM public.support_tickets
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Super admins manage messages" ON public.support_ticket_messages
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Feedback / NPS
CREATE TABLE public.platform_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL,
  created_by UUID NOT NULL,
  type TEXT NOT NULL DEFAULT 'suggestion',
  message TEXT,
  nps_score INTEGER,
  nps_category TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  super_admin_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_platform_feedback_restaurant ON public.platform_feedback(restaurant_id);
CREATE INDEX idx_platform_feedback_type ON public.platform_feedback(type);

ALTER TABLE public.platform_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view own feedback" ON public.platform_feedback
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())));

CREATE POLICY "Admins create own feedback" ON public.platform_feedback
  FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())) AND created_by = auth.uid());

CREATE POLICY "Super admins manage feedback" ON public.platform_feedback
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_platform_feedback_updated_at
  BEFORE UPDATE ON public.platform_feedback
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Trigger validação NPS e categoria
CREATE OR REPLACE FUNCTION public.validate_platform_feedback()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.type NOT IN ('feature_request','suggestion','nps','outro') THEN
    RAISE EXCEPTION 'tipo inválido: %', NEW.type USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status NOT IN ('new','reviewed','planned','done','dismissed') THEN
    RAISE EXCEPTION 'status inválido: %', NEW.status USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.nps_score IS NOT NULL THEN
    IF NEW.nps_score < 0 OR NEW.nps_score > 10 THEN
      RAISE EXCEPTION 'nps_score deve estar entre 0 e 10' USING ERRCODE = 'check_violation';
    END IF;
    NEW.nps_category := CASE
      WHEN NEW.nps_score >= 9 THEN 'promotor'
      WHEN NEW.nps_score >= 7 THEN 'neutro'
      ELSE 'detrator'
    END;
  ELSE
    NEW.nps_category := NULL;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_platform_feedback_trg
  BEFORE INSERT OR UPDATE ON public.platform_feedback
  FOR EACH ROW EXECUTE FUNCTION public.validate_platform_feedback();

-- Trigger validação support_tickets
CREATE OR REPLACE FUNCTION public.validate_support_ticket()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.category NOT IN ('bug','duvida','financeiro','outro') THEN
    RAISE EXCEPTION 'categoria inválida' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.priority NOT IN ('baixa','normal','alta') THEN
    RAISE EXCEPTION 'prioridade inválida' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status NOT IN ('open','in_progress','resolved','closed') THEN
    RAISE EXCEPTION 'status inválido' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_support_ticket_trg
  BEFORE INSERT OR UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.validate_support_ticket();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_tickets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_ticket_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_feedback;
