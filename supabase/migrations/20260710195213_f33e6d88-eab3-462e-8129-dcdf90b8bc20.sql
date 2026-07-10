
-- Enum de status do domínio
DO $$ BEGIN
  CREATE TYPE public.custom_domain_status AS ENUM ('pending','verifying','active','failed','offline');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE public.restaurant_domains (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  hostname text NOT NULL,
  status public.custom_domain_status NOT NULL DEFAULT 'pending',
  is_primary boolean NOT NULL DEFAULT true,
  verification_token text,
  verification_record_name text,
  cloudflare_hostname_id text,
  ssl_status text,
  ssl_issued_at timestamptz,
  last_verified_at timestamptz,
  last_error text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX restaurant_domains_hostname_key
  ON public.restaurant_domains (lower(hostname));
CREATE INDEX restaurant_domains_restaurant_idx
  ON public.restaurant_domains (restaurant_id);
CREATE INDEX restaurant_domains_status_idx
  ON public.restaurant_domains (status);

-- Só 1 primário por restaurante
CREATE UNIQUE INDEX restaurant_domains_primary_unique
  ON public.restaurant_domains (restaurant_id)
  WHERE is_primary = true;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurant_domains TO authenticated;
GRANT ALL ON public.restaurant_domains TO service_role;

ALTER TABLE public.restaurant_domains ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners manage their restaurant domains"
  ON public.restaurant_domains
  FOR ALL
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin'::app_role)
    OR restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  );

-- Trigger updated_at
CREATE TRIGGER restaurant_domains_touch_updated_at
BEFORE UPDATE ON public.restaurant_domains
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- View pública: só domínios ativos, campos mínimos, para o resolver do frontend
CREATE OR REPLACE VIEW public.restaurant_domains_public
WITH (security_invoker = true)
AS
SELECT
  lower(d.hostname) AS hostname,
  d.restaurant_id,
  r.slug AS restaurant_slug,
  d.is_primary
FROM public.restaurant_domains d
JOIN public.restaurants r ON r.id = d.restaurant_id
WHERE d.status = 'active'
  AND r.is_active = true;

GRANT SELECT ON public.restaurant_domains_public TO anon, authenticated;
