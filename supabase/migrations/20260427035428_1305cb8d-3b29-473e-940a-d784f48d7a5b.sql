-- Adiciona suporte a agendamento de campanhas de WhatsApp.
-- A coluna `scheduled_for` armazena quando a campanha deve começar a sair.
-- O status livre (text) já permite os valores 'draft' | 'scheduled' | 'sent' | 'failed'.
ALTER TABLE public.customer_campaigns
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ NULL;

CREATE INDEX IF NOT EXISTS idx_customer_campaigns_scheduled_for
  ON public.customer_campaigns (scheduled_for)
  WHERE scheduled_for IS NOT NULL;