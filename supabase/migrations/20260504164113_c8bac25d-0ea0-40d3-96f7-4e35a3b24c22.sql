-- Helper: quem pode participar de uma sessão de suporte
CREATE OR REPLACE FUNCTION public.can_access_support_chat_session(_user_id uuid, _session_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.support_chat_sessions s
    WHERE s.id = _session_id
      AND (
        public.has_role(_user_id, 'super_admin'::app_role)
        OR (
          public.has_role(_user_id, 'admin'::app_role)
          AND s.restaurant_id IN (SELECT public.get_user_restaurant_ids(_user_id))
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.can_access_support_chat_session(uuid, uuid) TO authenticated;

-- Colunas de anexo nas mensagens
ALTER TABLE public.support_chat_messages
  ADD COLUMN IF NOT EXISTS attachment_url   text,
  ADD COLUMN IF NOT EXISTS attachment_type  text,
  ADD COLUMN IF NOT EXISTS attachment_name  text,
  ADD COLUMN IF NOT EXISTS attachment_size  integer;

-- Bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('support-chat-attachments', 'support-chat-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- Políticas no storage.objects (bucket público para leitura via URL)
DROP POLICY IF EXISTS "Support attachments public read" ON storage.objects;
CREATE POLICY "Support attachments public read"
ON storage.objects FOR SELECT
USING (bucket_id = 'support-chat-attachments');

DROP POLICY IF EXISTS "Support attachments participants write" ON storage.objects;
CREATE POLICY "Support attachments participants write"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'support-chat-attachments'
  AND public.can_access_support_chat_session(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
);

DROP POLICY IF EXISTS "Support attachments participants delete" ON storage.objects;
CREATE POLICY "Support attachments participants delete"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'support-chat-attachments'
  AND public.can_access_support_chat_session(
    auth.uid(),
    NULLIF((storage.foldername(name))[1], '')::uuid
  )
);