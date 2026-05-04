
-- =========================
-- SESSIONS
-- =========================
CREATE TABLE public.support_chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id UUID REFERENCES public.support_tickets(id) ON DELETE SET NULL,
  restaurant_id UUID NOT NULL,
  created_by UUID NOT NULL,
  assigned_agent_id UUID,
  subject TEXT,
  status TEXT NOT NULL DEFAULT 'waiting',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  assigned_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  wait_seconds INTEGER,
  rating INTEGER,
  rating_comment TEXT,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_chat_sessions_status ON public.support_chat_sessions(status);
CREATE INDEX idx_support_chat_sessions_restaurant ON public.support_chat_sessions(restaurant_id);
CREATE INDEX idx_support_chat_sessions_agent ON public.support_chat_sessions(assigned_agent_id);

ALTER TABLE public.support_chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage own chat sessions" ON public.support_chat_sessions
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())) AND created_by = auth.uid());

CREATE POLICY "Super admins manage all chat sessions" ON public.support_chat_sessions
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE TRIGGER update_support_chat_sessions_updated_at
  BEFORE UPDATE ON public.support_chat_sessions
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Validação status
CREATE OR REPLACE FUNCTION public.validate_support_chat_session()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status NOT IN ('waiting','active','ended') THEN
    RAISE EXCEPTION 'status inválido: %', NEW.status USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.rating IS NOT NULL AND (NEW.rating < 1 OR NEW.rating > 5) THEN
    RAISE EXCEPTION 'rating fora do intervalo (1-5)' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER validate_support_chat_session_tg
  BEFORE INSERT OR UPDATE ON public.support_chat_sessions
  FOR EACH ROW EXECUTE FUNCTION public.validate_support_chat_session();

-- =========================
-- MESSAGES
-- =========================
CREATE TABLE public.support_chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.support_chat_sessions(id) ON DELETE CASCADE,
  author_id UUID,
  author_role TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_chat_messages_session ON public.support_chat_messages(session_id);

ALTER TABLE public.support_chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins read messages of own chat" ON public.support_chat_messages
  FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND session_id IN (
      SELECT id FROM public.support_chat_sessions
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Admins write in own chat" ON public.support_chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    has_role(auth.uid(), 'admin'::app_role)
    AND author_id = auth.uid()
    AND author_role = 'admin'
    AND session_id IN (
      SELECT id FROM public.support_chat_sessions
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Super admins manage all chat messages" ON public.support_chat_messages
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- Atualiza last_message_at na sessão
CREATE OR REPLACE FUNCTION public.bump_support_chat_session_last_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.support_chat_sessions
    SET last_message_at = now(), updated_at = now()
    WHERE id = NEW.session_id;
  RETURN NEW;
END $$;

CREATE TRIGGER bump_chat_session_on_message
  AFTER INSERT ON public.support_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.bump_support_chat_session_last_message();

-- =========================
-- AGENT PRESENCE
-- =========================
CREATE TABLE public.support_agent_presence (
  agent_id UUID PRIMARY KEY,
  display_name TEXT,
  avatar_url TEXT,
  status TEXT NOT NULL DEFAULT 'offline',
  active_chats_count INTEGER NOT NULL DEFAULT 0,
  max_concurrent_chats INTEGER NOT NULL DEFAULT 3,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.support_agent_presence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Super admins read presence" ON public.support_agent_presence
  FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Super admins manage own presence" ON public.support_agent_presence
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role) AND agent_id = auth.uid())
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role) AND agent_id = auth.uid());

CREATE TRIGGER update_support_agent_presence_updated_at
  BEFORE UPDATE ON public.support_agent_presence
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================
-- TYPING (efêmero)
-- =========================
CREATE TABLE public.support_chat_typing (
  session_id UUID NOT NULL REFERENCES public.support_chat_sessions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  user_role TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (session_id, user_id)
);

ALTER TABLE public.support_chat_typing ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins typing in own chat" ON public.support_chat_typing
  FOR ALL TO authenticated
  USING (
    user_id = auth.uid() AND has_role(auth.uid(), 'admin'::app_role)
    AND session_id IN (
      SELECT id FROM public.support_chat_sessions
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  )
  WITH CHECK (
    user_id = auth.uid() AND has_role(auth.uid(), 'admin'::app_role)
    AND session_id IN (
      SELECT id FROM public.support_chat_sessions
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Admins read typing in own chat" ON public.support_chat_typing
  FOR SELECT TO authenticated
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    AND session_id IN (
      SELECT id FROM public.support_chat_sessions
      WHERE restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
    )
  );

CREATE POLICY "Super admins manage typing" ON public.support_chat_typing
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- =========================
-- FUNÇÕES
-- =========================

-- Inicia uma sessão de chat para o admin/restaurante atual
CREATE OR REPLACE FUNCTION public.start_support_chat(_restaurant_id UUID, _subject TEXT DEFAULT NULL)
RETURNS public.support_chat_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _existing public.support_chat_sessions;
  _new public.support_chat_sessions;
BEGIN
  IF NOT (has_role(auth.uid(), 'admin'::app_role)
          AND _restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- reaproveita sessão aberta
  SELECT * INTO _existing FROM public.support_chat_sessions
   WHERE restaurant_id = _restaurant_id
     AND created_by = auth.uid()
     AND status IN ('waiting','active')
   ORDER BY started_at DESC
   LIMIT 1;

  IF FOUND THEN
    RETURN _existing;
  END IF;

  INSERT INTO public.support_chat_sessions (restaurant_id, created_by, subject, status)
  VALUES (_restaurant_id, auth.uid(), _subject, 'waiting')
  RETURNING * INTO _new;

  -- mensagem de sistema
  INSERT INTO public.support_chat_messages (session_id, author_id, author_role, message)
  VALUES (_new.id, NULL, 'system', 'Você está na fila. Em breve um atendente irá iniciar a conversa.');

  RETURN _new;
END $$;

-- Posição na fila + atendentes online + tempo médio (segundos)
CREATE OR REPLACE FUNCTION public.get_support_queue_status(_session_id UUID DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _agents_online INT;
  _avg_wait NUMERIC;
  _position INT := NULL;
  _waiting_total INT;
BEGIN
  SELECT count(*) INTO _agents_online
    FROM public.support_agent_presence
   WHERE status = 'online' AND last_heartbeat_at > now() - interval '60 seconds';

  SELECT COALESCE(AVG(wait_seconds), 0) INTO _avg_wait
    FROM (
      SELECT wait_seconds FROM public.support_chat_sessions
       WHERE wait_seconds IS NOT NULL
         AND ended_at > now() - interval '24 hours'
       ORDER BY ended_at DESC
       LIMIT 50
    ) s;

  SELECT count(*) INTO _waiting_total
    FROM public.support_chat_sessions WHERE status = 'waiting';

  IF _session_id IS NOT NULL THEN
    SELECT pos INTO _position FROM (
      SELECT id, row_number() OVER (ORDER BY started_at ASC) AS pos
        FROM public.support_chat_sessions WHERE status='waiting'
    ) q WHERE q.id = _session_id;
  END IF;

  RETURN jsonb_build_object(
    'agents_online', _agents_online,
    'avg_wait_seconds', COALESCE(_avg_wait, 0),
    'waiting_total', _waiting_total,
    'position', _position
  );
END $$;

-- Atendente pega o próximo da fila
CREATE OR REPLACE FUNCTION public.claim_next_support_chat()
RETURNS public.support_chat_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _agent_id UUID := auth.uid();
  _presence public.support_agent_presence;
  _session public.support_chat_sessions;
BEGIN
  IF NOT has_role(_agent_id, 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO _presence FROM public.support_agent_presence WHERE agent_id = _agent_id;
  IF NOT FOUND THEN
    INSERT INTO public.support_agent_presence (agent_id, status, last_heartbeat_at)
    VALUES (_agent_id, 'online', now())
    RETURNING * INTO _presence;
  END IF;

  IF _presence.active_chats_count >= _presence.max_concurrent_chats THEN
    RAISE EXCEPTION 'limite de atendimentos simultâneos atingido' USING ERRCODE = 'check_violation';
  END IF;

  -- pega próximo waiting
  UPDATE public.support_chat_sessions
     SET status = 'active',
         assigned_agent_id = _agent_id,
         assigned_at = now(),
         wait_seconds = EXTRACT(EPOCH FROM (now() - started_at))::int,
         updated_at = now()
   WHERE id = (
     SELECT id FROM public.support_chat_sessions
      WHERE status = 'waiting'
      ORDER BY started_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
   )
   RETURNING * INTO _session;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'fila vazia';
  END IF;

  UPDATE public.support_agent_presence
     SET active_chats_count = active_chats_count + 1,
         last_heartbeat_at = now()
   WHERE agent_id = _agent_id;

  INSERT INTO public.support_chat_messages (session_id, author_id, author_role, message)
  VALUES (_session.id, _agent_id, 'system',
          COALESCE(_presence.display_name, 'Atendente') || ' entrou no atendimento.');

  RETURN _session;
END $$;

-- Encerra um chat
CREATE OR REPLACE FUNCTION public.end_support_chat(_session_id UUID, _rating INT DEFAULT NULL, _comment TEXT DEFAULT NULL)
RETURNS public.support_chat_sessions
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _session public.support_chat_sessions;
BEGIN
  SELECT * INTO _session FROM public.support_chat_sessions WHERE id = _session_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'sessão não encontrada'; END IF;

  IF NOT (
    has_role(auth.uid(), 'super_admin'::app_role)
    OR (has_role(auth.uid(), 'admin'::app_role) AND _session.restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid())))
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.support_chat_sessions
     SET status='ended', ended_at=now(),
         rating = COALESCE(_rating, rating),
         rating_comment = COALESCE(_comment, rating_comment),
         updated_at = now()
   WHERE id = _session_id
   RETURNING * INTO _session;

  IF _session.assigned_agent_id IS NOT NULL THEN
    UPDATE public.support_agent_presence
       SET active_chats_count = GREATEST(active_chats_count - 1, 0)
     WHERE agent_id = _session.assigned_agent_id;
  END IF;

  INSERT INTO public.support_chat_messages (session_id, author_id, author_role, message)
  VALUES (_session_id, NULL, 'system', 'Atendimento encerrado.');

  RETURN _session;
END $$;

-- Heartbeat / atualização de status do atendente
CREATE OR REPLACE FUNCTION public.support_agent_heartbeat(_status TEXT DEFAULT 'online', _display_name TEXT DEFAULT NULL)
RETURNS public.support_agent_presence
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _agent_id UUID := auth.uid();
  _row public.support_agent_presence;
BEGIN
  IF NOT has_role(_agent_id, 'super_admin'::app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF _status NOT IN ('online','away','offline') THEN
    RAISE EXCEPTION 'status inválido' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.support_agent_presence (agent_id, display_name, status, last_heartbeat_at)
  VALUES (_agent_id, _display_name, _status, now())
  ON CONFLICT (agent_id) DO UPDATE
    SET status = EXCLUDED.status,
        display_name = COALESCE(EXCLUDED.display_name, public.support_agent_presence.display_name),
        last_heartbeat_at = now(),
        updated_at = now()
  RETURNING * INTO _row;

  -- marca como offline quem ficou inativo
  UPDATE public.support_agent_presence
     SET status='offline'
   WHERE status <> 'offline'
     AND last_heartbeat_at < now() - interval '90 seconds';

  RETURN _row;
END $$;

-- Contagem pública (para admins) de atendentes online
CREATE OR REPLACE FUNCTION public.get_support_agents_online()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _count INT; _avg NUMERIC;
BEGIN
  SELECT count(*) INTO _count FROM public.support_agent_presence
   WHERE status='online' AND last_heartbeat_at > now() - interval '60 seconds';
  SELECT COALESCE(AVG(wait_seconds),0) INTO _avg FROM (
    SELECT wait_seconds FROM public.support_chat_sessions
     WHERE wait_seconds IS NOT NULL AND ended_at > now() - interval '24 hours'
     ORDER BY ended_at DESC LIMIT 50
  ) s;
  RETURN jsonb_build_object('agents_online', _count, 'avg_wait_seconds', COALESCE(_avg,0));
END $$;

GRANT EXECUTE ON FUNCTION public.get_support_agents_online() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_support_queue_status(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_support_chat(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_support_chat() TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_support_chat(UUID, INT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_agent_heartbeat(TEXT, TEXT) TO authenticated;

-- =========================
-- REALTIME
-- =========================
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_chat_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_agent_presence;
ALTER PUBLICATION supabase_realtime ADD TABLE public.support_chat_typing;

ALTER TABLE public.support_chat_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.support_chat_messages REPLICA IDENTITY FULL;
ALTER TABLE public.support_agent_presence REPLICA IDENTITY FULL;
ALTER TABLE public.support_chat_typing REPLICA IDENTITY FULL;
