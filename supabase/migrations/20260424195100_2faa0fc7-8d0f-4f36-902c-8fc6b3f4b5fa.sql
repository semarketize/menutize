-- Adicionar valores que faltam ao enum payment_recipient_status
DO $$
BEGIN
  -- registration: pré-credenciamento (Pagar.me)
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'registration' AND enumtypid = 'payment_recipient_status'::regtype) THEN
    ALTER TYPE payment_recipient_status ADD VALUE 'registration';
  END IF;
  -- affiliation: aguardando aprovação Pagar.me (até 72h)
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'affiliation' AND enumtypid = 'payment_recipient_status'::regtype) THEN
    ALTER TYPE payment_recipient_status ADD VALUE 'affiliation';
  END IF;
  -- refused: recusado no pré-credenciamento ou afiliação
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'refused' AND enumtypid = 'payment_recipient_status'::regtype) THEN
    ALTER TYPE payment_recipient_status ADD VALUE 'refused';
  END IF;
  -- suspended: pendências na afiliação ou inatividade
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'suspended' AND enumtypid = 'payment_recipient_status'::regtype) THEN
    ALTER TYPE payment_recipient_status ADD VALUE 'suspended';
  END IF;
  -- blocked: comportamento suspeito após ativo
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'blocked' AND enumtypid = 'payment_recipient_status'::regtype) THEN
    ALTER TYPE payment_recipient_status ADD VALUE 'blocked';
  END IF;
  -- inactive: monitorado após suspeita comprovada
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'inactive' AND enumtypid = 'payment_recipient_status'::regtype) THEN
    ALTER TYPE payment_recipient_status ADD VALUE 'inactive';
  END IF;
END $$;