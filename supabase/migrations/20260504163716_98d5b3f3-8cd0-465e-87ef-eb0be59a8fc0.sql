CREATE OR REPLACE FUNCTION public.claim_support_chat(_session_id UUID)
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

  UPDATE public.support_chat_sessions
     SET status = 'active',
         assigned_agent_id = _agent_id,
         assigned_at = now(),
         wait_seconds = EXTRACT(EPOCH FROM (now() - started_at))::int,
         updated_at = now()
   WHERE id = (
     SELECT id FROM public.support_chat_sessions
      WHERE id = _session_id AND status = 'waiting'
      FOR UPDATE SKIP LOCKED
      LIMIT 1
   )
   RETURNING * INTO _session;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'sessão indisponível ou já atendida';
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

GRANT EXECUTE ON FUNCTION public.claim_support_chat(UUID) TO authenticated;