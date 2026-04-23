CREATE TYPE public.payment_gateway_provider AS ENUM ('pagarme', 'asaas');
CREATE TYPE public.payment_onboarding_status AS ENUM ('not_started', 'draft', 'pending_submission', 'in_review', 'pending_documents', 'approved', 'rejected', 'suspended');
CREATE TYPE public.payment_fee_mode AS ENUM ('percentage', 'fixed', 'hybrid');
CREATE TYPE public.payment_recipient_status AS ENUM ('pending', 'under_review', 'active', 'rejected', 'disabled');
CREATE TYPE public.payment_document_status AS ENUM ('pending', 'submitted', 'approved', 'rejected');
CREATE TYPE public.payment_transaction_status AS ENUM ('pending', 'processing', 'authorized', 'awaiting_payment', 'paid', 'failed', 'cancelled', 'refunded', 'partially_refunded', 'chargeback');

CREATE TABLE public.restaurant_payment_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  provider public.payment_gateway_provider,
  onboarding_status public.payment_onboarding_status NOT NULL DEFAULT 'not_started',
  onboarding_step integer NOT NULL DEFAULT 1,
  status_reason text,
  payment_online_enabled boolean NOT NULL DEFAULT false,
  pix_enabled boolean NOT NULL DEFAULT false,
  card_enabled boolean NOT NULL DEFAULT false,
  card_installments_enabled boolean NOT NULL DEFAULT false,
  card_installments_max integer NOT NULL DEFAULT 1,
  fallback_to_offline boolean NOT NULL DEFAULT true,
  platform_fee_mode public.payment_fee_mode NOT NULL DEFAULT 'percentage',
  platform_fee_percentage numeric(5,2) NOT NULL DEFAULT 0,
  platform_fee_fixed_amount numeric(10,2) NOT NULL DEFAULT 0,
  onboarding_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  settings_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_submitted_at timestamptz,
  approved_at timestamptz,
  rejected_at timestamptz,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.restaurant_payment_recipients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL UNIQUE REFERENCES public.restaurants(id) ON DELETE CASCADE,
  provider public.payment_gateway_provider NOT NULL,
  external_recipient_id text,
  external_account_id text,
  external_split_rule_id text,
  recipient_status public.payment_recipient_status NOT NULL DEFAULT 'pending',
  legal_name text,
  document_number_masked text,
  bank_name text,
  bank_account_masked text,
  account_holder_name text,
  transfer_schedule text,
  anticipation_enabled boolean NOT NULL DEFAULT false,
  recipient_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.restaurant_payment_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  provider public.payment_gateway_provider,
  document_type text NOT NULL,
  file_path text NOT NULL,
  provider_document_id text,
  status public.payment_document_status NOT NULL DEFAULT 'pending',
  rejection_reason text,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider public.payment_gateway_provider NOT NULL,
  payment_method public.payment_method,
  transaction_status public.payment_transaction_status NOT NULL DEFAULT 'pending',
  external_payment_id text,
  external_charge_id text,
  external_pix_id text,
  external_checkout_id text,
  external_customer_id text,
  amount_gross numeric(10,2) NOT NULL DEFAULT 0,
  platform_fee_amount numeric(10,2) NOT NULL DEFAULT 0,
  gateway_fee_amount numeric(10,2) NOT NULL DEFAULT 0,
  amount_net numeric(10,2) NOT NULL DEFAULT 0,
  split_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  transaction_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  authorized_at timestamptz,
  captured_at timestamptz,
  paid_at timestamptz,
  failed_at timestamptz,
  cancelled_at timestamptz,
  refunded_at timestamptz,
  chargeback_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payment_webhooks_log
  ADD COLUMN provider public.payment_gateway_provider,
  ADD COLUMN external_event_id text,
  ADD COLUMN external_payment_id text,
  ADD COLUMN signature_valid boolean,
  ADD COLUMN delivery_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN processed_at timestamptz,
  ADD COLUMN event_metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.orders
  ADD COLUMN payment_gateway_provider public.payment_gateway_provider,
  ADD COLUMN payment_external_charge_id text,
  ADD COLUMN payment_external_pix_id text,
  ADD COLUMN payment_external_checkout_id text,
  ADD COLUMN payment_split_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN payment_authorized_at timestamptz,
  ADD COLUMN payment_captured_at timestamptz,
  ADD COLUMN payment_failed_at timestamptz,
  ADD COLUMN payment_cancelled_at timestamptz,
  ADD COLUMN payment_refunded_at timestamptz,
  ADD COLUMN payment_chargeback_at timestamptz;

CREATE INDEX idx_restaurant_payment_settings_restaurant ON public.restaurant_payment_settings(restaurant_id);
CREATE INDEX idx_restaurant_payment_settings_provider ON public.restaurant_payment_settings(provider);
CREATE INDEX idx_restaurant_payment_recipients_restaurant ON public.restaurant_payment_recipients(restaurant_id);
CREATE INDEX idx_restaurant_payment_documents_restaurant ON public.restaurant_payment_documents(restaurant_id);
CREATE INDEX idx_restaurant_payment_documents_status ON public.restaurant_payment_documents(status);
CREATE INDEX idx_payment_transactions_restaurant ON public.payment_transactions(restaurant_id);
CREATE INDEX idx_payment_transactions_order ON public.payment_transactions(order_id);
CREATE INDEX idx_payment_transactions_status ON public.payment_transactions(transaction_status);
CREATE INDEX idx_payment_transactions_provider ON public.payment_transactions(provider);
CREATE INDEX idx_payment_webhooks_log_provider ON public.payment_webhooks_log(provider);
CREATE INDEX idx_payment_webhooks_log_external_payment ON public.payment_webhooks_log(external_payment_id);

ALTER TABLE public.restaurant_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_payment_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.restaurant_payment_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage own payment settings"
ON public.restaurant_payment_settings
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

CREATE POLICY "Super admins can manage all payment settings"
ON public.restaurant_payment_settings
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Admins can manage own payment recipients"
ON public.restaurant_payment_recipients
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

CREATE POLICY "Super admins can manage all payment recipients"
ON public.restaurant_payment_recipients
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Admins can manage own payment documents"
ON public.restaurant_payment_documents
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

CREATE POLICY "Super admins can manage all payment documents"
ON public.restaurant_payment_documents
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "Admins can view own payment transactions"
ON public.payment_transactions
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

CREATE POLICY "Admins can update own payment transactions"
ON public.payment_transactions
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

CREATE POLICY "Super admins can manage all payment transactions"
ON public.payment_transactions
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "System can insert payment transactions"
ON public.payment_transactions
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

CREATE TRIGGER update_restaurant_payment_settings_updated_at
BEFORE UPDATE ON public.restaurant_payment_settings
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_restaurant_payment_recipients_updated_at
BEFORE UPDATE ON public.restaurant_payment_recipients
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_restaurant_payment_documents_updated_at
BEFORE UPDATE ON public.restaurant_payment_documents
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_payment_transactions_updated_at
BEFORE UPDATE ON public.payment_transactions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();