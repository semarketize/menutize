-- Garante REPLICA IDENTITY FULL para que o payload do realtime contenha
-- a row inteira (necessário para detectar transições de status no cliente).
ALTER TABLE public.payment_transactions REPLICA IDENTITY FULL;
ALTER TABLE public.pagarme_withdrawals REPLICA IDENTITY FULL;

-- Adiciona as tabelas à publicação supabase_realtime (idempotente).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'payment_transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_transactions;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'pagarme_withdrawals'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.pagarme_withdrawals;
  END IF;
END $$;