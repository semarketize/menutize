-- Add new enum value for awaiting manual review (only if not already present)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'payment_onboarding_status'
      AND e.enumlabel = 'awaiting_manual_review'
  ) THEN
    ALTER TYPE public.payment_onboarding_status ADD VALUE 'awaiting_manual_review';
  END IF;
END$$;

-- Create enum for activation request status
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_activation_request_status') THEN
    CREATE TYPE public.payment_activation_request_status AS ENUM (
      'pending',
      'in_creation',
      'linked',
      'rejected'
    );
  END IF;
END$$;

-- Create the payment_activation_requests table
CREATE TABLE IF NOT EXISTS public.payment_activation_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL,
  requested_by UUID NOT NULL,
  status public.payment_activation_request_status NOT NULL DEFAULT 'pending',
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes_admin TEXT,
  rejection_reason TEXT,
  linked_recipient_id TEXT,
  reviewed_at TIMESTAMP WITH TIME ZONE,
  reviewed_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_par_restaurant_id ON public.payment_activation_requests(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_par_status ON public.payment_activation_requests(status);
CREATE INDEX IF NOT EXISTS idx_par_created_at ON public.payment_activation_requests(created_at DESC);

ALTER TABLE public.payment_activation_requests ENABLE ROW LEVEL SECURITY;

-- Restaurant admins can view their own requests
CREATE POLICY "Admins view own activation requests"
ON public.payment_activation_requests
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

-- Restaurant admins can create their own requests
CREATE POLICY "Admins create own activation requests"
ON public.payment_activation_requests
FOR INSERT
TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  AND requested_by = auth.uid()
);

-- Restaurant admins can update their own requests only while still pending (e.g., to add docs)
CREATE POLICY "Admins update own pending activation requests"
ON public.payment_activation_requests
FOR UPDATE
TO authenticated
USING (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
  AND status = 'pending'
)
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IN (SELECT get_user_restaurant_ids(auth.uid()))
);

-- Super admins can do everything
CREATE POLICY "Super admins manage all activation requests"
ON public.payment_activation_requests
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

-- updated_at trigger
CREATE TRIGGER trg_par_updated_at
BEFORE UPDATE ON public.payment_activation_requests
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();