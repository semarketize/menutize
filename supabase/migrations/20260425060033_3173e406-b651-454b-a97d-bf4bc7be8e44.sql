
-- ============================================================
-- Biblioteca pública de templates de WhatsApp
-- ============================================================
CREATE TABLE IF NOT EXISTS public.whatsapp_template_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger_type text NOT NULL,
  status text,
  tone text NOT NULL DEFAULT 'amigavel',
  title text NOT NULL,
  description text,
  template text NOT NULL,
  variables_used text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS whatsapp_template_library_trigger_idx
  ON public.whatsapp_template_library (trigger_type, is_active, order_index);

ALTER TABLE public.whatsapp_template_library ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view active templates"
  ON public.whatsapp_template_library;
CREATE POLICY "Public can view active templates"
  ON public.whatsapp_template_library
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

DROP POLICY IF EXISTS "Super admins manage template library"
  ON public.whatsapp_template_library;
CREATE POLICY "Super admins manage template library"
  ON public.whatsapp_template_library
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin'::public.app_role));

DROP TRIGGER IF EXISTS set_timestamp_whatsapp_template_library
  ON public.whatsapp_template_library;
CREATE TRIGGER set_timestamp_whatsapp_template_library
  BEFORE UPDATE ON public.whatsapp_template_library
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- ============================================================
-- Seeds: templates prontos para os novos eventos
-- ============================================================
INSERT INTO public.whatsapp_template_library
  (trigger_type, tone, title, description, template, variables_used, order_index)
VALUES
  -- PIX gerado — amigável
  ('pix_generated', 'amigavel', 'PIX amigável com instruções',
   'Mensagem calorosa com QR/copia-e-cola e CTA para acompanhar.',
   E'Olá {nome}! 💚 Seu pedido *#{numero_pedido}* está reservado.\n\n💰 *Total:* {valor_total}\n⏱️ *Validade do PIX:* {validade_pix}\n\n📲 Pague pelo app do seu banco usando o código abaixo:\n\n`{codigo_pix}`\n\n🔗 Ou acompanhe e copie aqui: {link_pagamento}\n\nAssim que cair, o pedido entra em produção. 🍳',
   ARRAY['nome','numero_pedido','valor_total','validade_pix','codigo_pix','link_pagamento'],
   1),

  ('pix_generated', 'direto', 'PIX direto ao ponto',
   'Curto, objetivo, foco no copia-e-cola.',
   E'{nome}, seu PIX do pedido #{numero_pedido} ({valor_total}) está pronto.\n\nCódigo: `{codigo_pix}`\nValidade: {validade_pix}\n\nLink: {link_pagamento}',
   ARRAY['nome','numero_pedido','valor_total','codigo_pix','validade_pix','link_pagamento'],
   2),

  ('pix_generated', 'premium', 'PIX premium e elegante',
   'Tom sofisticado, ideal para restaurantes premium.',
   E'Prezado(a) {nome},\n\nSeu pedido *#{numero_pedido}* foi reservado em nosso sistema.\n\n*Investimento:* {valor_total}\n*Validade da cobrança:* {validade_pix}\n\nUtilize o código PIX abaixo para concluir:\n\n`{codigo_pix}`\n\nPara sua conveniência, também disponibilizamos o link: {link_pagamento}\n\nAgradecemos a preferência. 🥂',
   ARRAY['nome','numero_pedido','valor_total','validade_pix','codigo_pix','link_pagamento'],
   3),

  -- Cartão recusado — amigável
  ('card_declined', 'amigavel', 'Cartão recusado — amigável',
   'Mensagem empática com sugestão de tentar novamente ou usar PIX.',
   E'Oi {nome}! 😕 Sua compra de *{valor_total}* no pedido *#{numero_pedido}* não foi aprovada pela operadora do cartão.\n\nMotivo: {motivo_recusa}\n\nVocê pode tentar novamente com outro cartão ou pagar via PIX (aprovação na hora):\n👉 {link_pagamento}\n\nQualquer dúvida, é só responder aqui. 💚',
   ARRAY['nome','numero_pedido','valor_total','motivo_recusa','link_pagamento'],
   1),

  ('card_declined', 'direto', 'Cartão recusado — direto',
   'Curto e objetivo, com link para tentar novamente.',
   E'{nome}, o cartão foi recusado no pedido #{numero_pedido} ({valor_total}).\n\nMotivo: {motivo_recusa}\n\nTente outro cartão ou PIX: {link_pagamento}',
   ARRAY['nome','numero_pedido','valor_total','motivo_recusa','link_pagamento'],
   2),

  ('card_declined', 'premium', 'Cartão recusado — premium',
   'Tom respeitoso e formal.',
   E'Prezado(a) {nome},\n\nIdentificamos que sua transação de *{valor_total}* (pedido *#{numero_pedido}*) não foi autorizada pela operadora.\n\nMotivo informado: {motivo_recusa}\n\nVocê pode tentar com outro cartão ou optar por PIX:\n{link_pagamento}\n\nEstamos à disposição. 🤝',
   ARRAY['nome','numero_pedido','valor_total','motivo_recusa','link_pagamento'],
   3),

  -- Após pedido — variantes
  ('post_order', 'amigavel', 'Confirmação calorosa',
   'Tom amigável com itens, total e link de rastreamento.',
   E'Olá {nome}! ✅ Recebemos seu pedido *#{numero_pedido}* na {nome_restaurante}.\n\n📋 *Itens:*\n{itens_pedido}\n\n💰 *Total:* {valor_total}{endereco_entrega}\n⏱️ *Tempo estimado:* {tempo_estimado}\n\n🔗 Acompanhe: {link_rastreamento}',
   ARRAY['nome','numero_pedido','nome_restaurante','itens_pedido','valor_total','endereco_entrega','tempo_estimado','link_rastreamento'],
   1),

  ('post_order', 'direto', 'Confirmação direta',
   'Curto, com total e link.',
   E'{nome}, pedido #{numero_pedido} confirmado na {nome_restaurante}.\nTotal: {valor_total}\nETA: {tempo_estimado}\nAcompanhe: {link_rastreamento}',
   ARRAY['nome','numero_pedido','nome_restaurante','valor_total','tempo_estimado','link_rastreamento'],
   2),

  -- Carrinho abandonado
  ('abandoned_cart', 'amigavel', 'Volta amigável ao carrinho',
   'Lembrete leve com humor.',
   E'Oi {nome}! 🛒 Seu pedido na {nome_restaurante} ficou pela metade — e a fome não espera. 😋\n\nFinaliza em poucos cliques: {link_pagamento}',
   ARRAY['nome','nome_restaurante','link_pagamento'],
   1)
ON CONFLICT DO NOTHING;
