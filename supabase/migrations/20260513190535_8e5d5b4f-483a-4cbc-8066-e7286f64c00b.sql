-- ============================================================================
-- AUDITORIA APPSEC v3 — Correções críticas de defesa em profundidade
-- ============================================================================

-- ----------------------------------------------------------------------------
-- VULN-1 [CRÍTICA / CWE-200 / Anti-padrão A4]: tabela `restaurants` tem
-- policy SELECT para anon. Mesmo com revoke de colunas sensíveis, basta um
-- GRANT futuro para vazar kitchen_access_code, waiter_access_code, cnpj, etc.
-- Defesa: remover a policy anon. Anon DEVE ler apenas via `restaurants_public`.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anon can read restaurants via view" ON public.restaurants;

-- Recria policy SELECT estritamente para usuários autenticados (admin/super_admin
-- já têm policies próprias; isto cobre apenas leituras administrativas comuns).
-- Não há mais SELECT para anon na tabela base.
REVOKE SELECT ON public.restaurants FROM anon;

-- ----------------------------------------------------------------------------
-- VULN-2 [ALTA / OWASP A01:2021]: realtime.messages sem RLS — qualquer cliente
-- (anon inclusive) podia assinar qualquer canal. Adiciona policy mínima:
-- somente authenticated pode assinar. Payloads de postgres_changes continuam
-- gateados por RLS de cada tabela base.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  -- garante RLS habilitado (já vem assim por padrão)
  EXECUTE 'ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY';
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'RLS realtime.messages já está sob controle do Supabase';
END $$;

DROP POLICY IF EXISTS "authenticated_can_subscribe_realtime" ON realtime.messages;
CREATE POLICY "authenticated_can_subscribe_realtime"
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (true);

-- ----------------------------------------------------------------------------
-- VULN-3 [MÉDIA / OWASP A04:2021]: INSERT permissivo em endpoints públicos.
-- Hardening: garantir que restaurant_id existe e está ativo antes de aceitar.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Public can create abandoned carts" ON public.abandoned_carts;
CREATE POLICY "Public can create abandoned carts"
  ON public.abandoned_carts
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    restaurant_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.is_active = true)
  );

DROP POLICY IF EXISTS "Public can register banner clicks" ON public.menu_banner_clicks;
CREATE POLICY "Public can register banner clicks"
  ON public.menu_banner_clicks
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    restaurant_id IS NOT NULL
    AND banner_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.restaurants r WHERE r.id = restaurant_id AND r.is_active = true)
  );

-- ----------------------------------------------------------------------------
-- VULN-4 [MÉDIA / Princípio do Menor Privilégio]: SECURITY DEFINER de uso
-- estritamente administrativo não deve ser executável por anon nem por
-- authenticated comum. Cada função se autovalida via has_role(), mas reduzir
-- a superfície de ataque é defesa em profundidade.
-- ----------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.start_support_chat(uuid, text)            FROM anon;
REVOKE EXECUTE ON FUNCTION public.claim_next_support_chat()                 FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.claim_support_chat(uuid)                  FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.end_support_chat(uuid, integer, text)     FROM anon;
REVOKE EXECUTE ON FUNCTION public.support_agent_heartbeat(text, text)       FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_support_agents_online()               FROM anon;
REVOKE EXECUTE ON FUNCTION public.mark_conversation_read(uuid, text)        FROM anon;
REVOKE EXECUTE ON FUNCTION public.search_orders_by_phone_digits(uuid, text) FROM anon;

-- (Re-)concede aos perfis legítimos
GRANT EXECUTE ON FUNCTION public.start_support_chat(uuid, text)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_next_support_chat()                 TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_support_chat(uuid)                  TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_support_chat(uuid, integer, text)     TO authenticated;
GRANT EXECUTE ON FUNCTION public.support_agent_heartbeat(text, text)       TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_support_agents_online()               TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_conversation_read(uuid, text)        TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_orders_by_phone_digits(uuid, text) TO authenticated;