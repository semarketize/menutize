-- 1) Tabela
CREATE TABLE public.whatsapp_message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id uuid NULL,
  category text NOT NULL,
  subcategory text NULL,
  title text NOT NULL,
  description text NULL,
  body text NOT NULL,
  suggested_variables text[] NOT NULL DEFAULT '{}',
  icon text NOT NULL DEFAULT 'MessageSquare',
  is_favorite boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT whatsapp_templates_category_check CHECK (
    category IN ('coupon','reactivation','seasonal','post_order','welcome','loyalty','review')
  )
);

CREATE INDEX idx_wa_templates_restaurant ON public.whatsapp_message_templates(restaurant_id);
CREATE INDEX idx_wa_templates_category ON public.whatsapp_message_templates(category);
CREATE INDEX idx_wa_templates_system ON public.whatsapp_message_templates(category) WHERE restaurant_id IS NULL;

-- 2) Trigger updated_at
CREATE TRIGGER update_wa_templates_updated_at
BEFORE UPDATE ON public.whatsapp_message_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) RLS
ALTER TABLE public.whatsapp_message_templates ENABLE ROW LEVEL SECURITY;

-- SELECT: sistema (restaurant_id NULL) ou do próprio restaurante
CREATE POLICY "Admins read system + own templates"
ON public.whatsapp_message_templates
FOR SELECT TO authenticated
USING (
  restaurant_id IS NULL
  OR restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
  OR public.has_role(auth.uid(), 'super_admin'::app_role)
);

-- INSERT: somente templates próprios
CREATE POLICY "Admins create own templates"
ON public.whatsapp_message_templates
FOR INSERT TO authenticated
WITH CHECK (
  has_role(auth.uid(), 'admin'::app_role)
  AND restaurant_id IS NOT NULL
  AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
);

-- UPDATE: somente próprios (system NULL fica imutável)
CREATE POLICY "Admins update own templates"
ON public.whatsapp_message_templates
FOR UPDATE TO authenticated
USING (
  restaurant_id IS NOT NULL
  AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
)
WITH CHECK (
  restaurant_id IS NOT NULL
  AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
);

-- DELETE: somente próprios
CREATE POLICY "Admins delete own templates"
ON public.whatsapp_message_templates
FOR DELETE TO authenticated
USING (
  restaurant_id IS NOT NULL
  AND restaurant_id IN (SELECT public.get_user_restaurant_ids(auth.uid()))
);

-- Super admin pleno
CREATE POLICY "Super admins manage all templates"
ON public.whatsapp_message_templates
FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'super_admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'super_admin'::app_role));

-- 4) Seed (~42 templates curados)
INSERT INTO public.whatsapp_message_templates (restaurant_id, category, subcategory, title, description, body, suggested_variables, icon) VALUES
-- ===== CUPOM & DESCONTO (12) =====
(NULL,'coupon','flash_promo','Cupom relâmpago %','Desconto percentual com urgência','🔥 {nome}, *promoção relâmpago* na {nome_restaurante}!\n\nUse o cupom *{cupom_codigo}* e ganhe *{cupom_desconto}* no seu pedido.\n\n⏰ Só até hoje à noite. Bora pedir? 😉',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Zap'),
(NULL,'coupon','fixed_value','Cupom valor fixo R$','Desconto em reais','{nome}, separamos um *vale-desconto* pra você 💚\n\nUse *{cupom_codigo}* e ganhe *{cupom_desconto}* de desconto na {nome_restaurante}.\n\nVálido só esta semana!',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Ticket'),
(NULL,'coupon','free_shipping','Frete grátis acima de X','Incentivo a aumentar ticket','🚚 *Frete grátis* esperando por você, {nome}!\n\nMonte seu pedido na {nome_restaurante} e use *{cupom_codigo}* — entregamos sem custo. 🎉',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}'],'Truck'),
(NULL,'coupon','daily_combo','Combo do dia','Oferta diária','🍽️ {nome}, o *combo do dia* na {nome_restaurante} tá imperdível!\n\nUse *{cupom_codigo}* pra garantir *{cupom_desconto}* extra. Só hoje!',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Utensils'),
(NULL,'coupon','last_day','Último dia da promo','Urgência final','⏳ {nome}, *hoje é o último dia* daquela promo na {nome_restaurante}!\n\nNão deixe passar — use *{cupom_codigo}* e aproveite *{cupom_desconto}*.',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Clock'),
(NULL,'coupon','welcome_first','Cupom de boas-vindas (1ª compra)','Conversão do primeiro pedido','Olá {nome}! 👋 Que bom te ver por aqui na {nome_restaurante}.\n\nNo seu *primeiro pedido*, use *{cupom_codigo}* e ganhe *{cupom_desconto}* de boas-vindas. 💚',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Gift'),
(NULL,'coupon','birthday','Cupom aniversário do cliente','Mimo no aniversário','🎂 Feliz aniversário, {nome}!\n\nA {nome_restaurante} preparou um presentinho: *{cupom_codigo}* dá *{cupom_desconto}* no seu pedido. Aproveite o seu dia! 🎁',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Cake'),
(NULL,'coupon','vip_redeem','Cupom resgate VIP','Recompensa exclusiva','👑 {nome}, como cliente *VIP* da {nome_restaurante}, você acaba de ganhar:\n\n*{cupom_codigo}* — *{cupom_desconto}* exclusivo. Obrigado por estar com a gente! 💚',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Crown'),
(NULL,'coupon','weekend_cashback','Cashback fim de semana','Ativação de fim de semana','🎉 {nome}, *fim de semana é dia de pedir* na {nome_restaurante}!\n\nUse *{cupom_codigo}* e ganhe *{cupom_desconto}* de volta. Sábado e domingo!',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'PiggyBank'),
(NULL,'coupon','two_for_one','Promoção 2x1','Combo dois por um','🍕 {nome}, *2 pelo preço de 1* hoje na {nome_restaurante}!\n\nUse *{cupom_codigo}* no checkout. Bom demais pra deixar passar! 😋',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}'],'Copy'),
(NULL,'coupon','progressive','Desconto progressivo','Aumenta com o ticket','💸 {nome}, quanto mais você pede, mais ganha!\n\nNa {nome_restaurante}, use *{cupom_codigo}* e o desconto cresce com o valor do pedido. Bora aproveitar?',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}'],'TrendingUp'),
(NULL,'coupon','lunch_hour','Cupom hora do almoço','Pico de almoço','🍽️ {nome}, *almoço com desconto* na {nome_restaurante}!\n\nDas 11h às 14h, use *{cupom_codigo}* e ganhe *{cupom_desconto}*. Rapidinho! 🚀',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Coffee'),

-- ===== REATIVAÇÃO & SAUDADE (8) =====
(NULL,'reactivation','soft_miss','Sentimos sua falta (leve)','Mensagem casual','Oi {nome}! 😊 Faz um tempinho que você não pede na {nome_restaurante}.\n\nTudo bem por aí? A gente tá com saudade! 💚',ARRAY['{nome}','{nome_restaurante}'],'Heart'),
(NULL,'reactivation','with_coupon','Reativação com cupom','Reativação com incentivo','{nome}, faz {dias_ausente} dias que a gente não te vê na {nome_restaurante}! 😢\n\nVolta com a gente: *{cupom_codigo}* dá *{cupom_desconto}* no seu próximo pedido. 🤗',ARRAY['{nome}','{nome_restaurante}','{dias_ausente}','{cupom_codigo}','{cupom_desconto}'],'RotateCcw'),
(NULL,'reactivation','favorite_dish','Lembrança do prato favorito','Personalização pelo histórico','{nome}, lembra do *{ultimo_produto}* que você ama? 😍\n\nTá te esperando aqui na {nome_restaurante}. Que tal repetir hoje?',ARRAY['{nome}','{nome_restaurante}','{ultimo_produto}'],'Utensils'),
(NULL,'reactivation','exclusive_offer','Oferta exclusiva inativos','Oferta segmentada','Oi {nome}! Preparamos uma *oferta especial só pra você*: use *{cupom_codigo}* na {nome_restaurante} e ganhe *{cupom_desconto}*.\n\nVamos matar essa saudade? 💚',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Sparkles'),
(NULL,'reactivation','survey','Pesquisa "por que não voltou?"','Feedback de inativos','Oi {nome}, tudo bem? 😊\n\nNotamos que você não pediu mais na {nome_restaurante}. Tem algo que poderíamos melhorar? Sua opinião vale muito pra gente! 🙏',ARRAY['{nome}','{nome_restaurante}'],'MessageCircle'),
(NULL,'reactivation','vip_back','Reativação VIP','VIPs ausentes','👑 {nome}, sua presença faz falta na {nome_restaurante}!\n\nComo cliente VIP, te garantimos *{cupom_codigo}* com *{cupom_desconto}* + atendimento prioritário. Volta logo! 💚',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Crown'),
(NULL,'reactivation','casual_long_time','"Faz tempo!" descontraído','Tom amigável','Eai {nome}, sumido(a)! 😄\n\nJá faz {dias_ausente} dias sem dar as caras na {nome_restaurante}... bora marcar um pedido aí?',ARRAY['{nome}','{nome_restaurante}','{dias_ausente}'],'Smile'),
(NULL,'reactivation','combo_back','Combo "volta especial"','Convite de retorno','🎁 {nome}, montamos um *combo de boas-vindas de volta* pra você na {nome_restaurante}!\n\nUse *{cupom_codigo}* e aproveite. Estamos te esperando! 🤗',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}'],'Gift'),

-- ===== DATAS COMEMORATIVAS & SAZONAIS (12) =====
(NULL,'seasonal','birthday','Aniversário do cliente','Data do cliente','🎉 Parabéns, {nome}! 🎂\n\nA {nome_restaurante} te deseja um dia incrível! Pra comemorar, use *{cupom_codigo}* e ganhe *{cupom_desconto}*. 🎁',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Cake'),
(NULL,'seasonal','mothers_day','Dia das Mães','Maio','💐 {nome}, *Feliz Dia das Mães*!\n\nA {nome_restaurante} preparou um cardápio especial. Use *{cupom_codigo}* e ganhe *{cupom_desconto}* pra celebrar com quem você ama. 💕',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Flower'),
(NULL,'seasonal','fathers_day','Dia dos Pais','Agosto','👨‍👧 {nome}, *Feliz Dia dos Pais*!\n\nNa {nome_restaurante} tem combo especial pra essa data. Use *{cupom_codigo}* e ganhe *{cupom_desconto}*. Bora celebrar? 🍻',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Heart'),
(NULL,'seasonal','valentines','Dia dos Namorados','Junho','❤️ {nome}, o *Dia dos Namorados* tá chegando!\n\nMonta um jantar especial com a {nome_restaurante} — use *{cupom_codigo}* e ganhe *{cupom_desconto}*. 💕',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Heart'),
(NULL,'seasonal','christmas','Natal','Dezembro','🎄 *Feliz Natal*, {nome}!\n\nA {nome_restaurante} te deseja uma ceia cheia de amor. Pra adoçar ainda mais, use *{cupom_codigo}* e ganhe *{cupom_desconto}*. 🎁',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Gift'),
(NULL,'seasonal','new_year','Ano Novo','Janeiro','🎆 {nome}, *Feliz Ano Novo*!\n\nQue 2025 venha cheio de coisa boa — começando por um pedido especial na {nome_restaurante}. Use *{cupom_codigo}* e celebre com a gente! 🥂',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}'],'Sparkles'),
(NULL,'seasonal','easter','Páscoa','Páscoa','🐰 {nome}, *Feliz Páscoa*!\n\nA {nome_restaurante} preparou opções especiais pra essa data. Use *{cupom_codigo}* e ganhe *{cupom_desconto}*. 🍫',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Egg'),
(NULL,'seasonal','festa_junina','Festa Junina','Junho','🎪 {nome}, *arraiá da {nome_restaurante}* chegou!\n\nUse *{cupom_codigo}* e ganhe *{cupom_desconto}* nos pedidos típicos. É de arrepiar! 🌽🔥',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Flame'),
(NULL,'seasonal','black_friday','Black Friday','Novembro','🖤 {nome}, *Black Friday* na {nome_restaurante}!\n\nUse *{cupom_codigo}* e leve *{cupom_desconto}* — o maior desconto do ano. Não perca! ⚡',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Zap'),
(NULL,'seasonal','carnival','Carnaval','Fevereiro','🎭 {nome}, *Carnaval na folia* com a {nome_restaurante}!\n\nUse *{cupom_codigo}* e ganhe *{cupom_desconto}* pra agitar a folia. 🥳',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'PartyPopper'),
(NULL,'seasonal','customer_day','Dia do Cliente','Setembro','💚 {nome}, hoje é o *Dia do Cliente* — e você merece o melhor!\n\nNa {nome_restaurante}, use *{cupom_codigo}* e ganhe *{cupom_desconto}* só hoje. Obrigado por ser nosso cliente! 🤗',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Heart'),
(NULL,'seasonal','theme_day','Data tema (genérico)','Datas extras (Pizzaiolo, Hambúrguer etc.)','🍕 {nome}, hoje é dia especial na {nome_restaurante}!\n\nComemora com a gente: *{cupom_codigo}* dá *{cupom_desconto}* no seu pedido. 🎉',ARRAY['{nome}','{nome_restaurante}','{cupom_codigo}','{cupom_desconto}'],'Star'),

-- ===== PÓS-PEDIDO, STATUS, AVALIAÇÃO E BOAS-VINDAS (10) =====
(NULL,'post_order','warm_confirmation','Confirmação calorosa','Logo após pedido','Olá {nome}! ✅ Recebemos seu pedido *#{numero_pedido}* com muito carinho na {nome_restaurante}.\n\n⏱️ Tempo estimado: {tempo_estimado}\n💰 Total: {valor_total}\n\nQualquer coisa, é só chamar por aqui! 💚',ARRAY['{nome}','{nome_restaurante}','{numero_pedido}','{tempo_estimado}','{valor_total}'],'CheckCircle'),
(NULL,'post_order','preparing','Em preparo','Status preparando','👨‍🍳 {nome}, seu pedido *#{numero_pedido}* já tá *em preparo* na {nome_restaurante}!\n\nFique de olho — logo logo sai pra você. 🔥',ARRAY['{nome}','{nome_restaurante}','{numero_pedido}'],'ChefHat'),
(NULL,'post_order','out_for_delivery','Saiu pra entrega','Status saiu para entrega','🛵 {nome}, *seu pedido saiu pra entrega*!\n\nEm instantes ele chega aí. Acompanhe em tempo real: {link_rastreamento}',ARRAY['{nome}','{numero_pedido}','{link_rastreamento}'],'Truck'),
(NULL,'review','delivered_review','Entregue + pedido de avaliação','Combinado pós-entrega','🎉 {nome}, seu pedido foi entregue!\n\nEsperamos que você tenha amado. Bora avaliar a {nome_restaurante}? Sua opinião nos ajuda muito 🌟',ARRAY['{nome}','{nome_restaurante}'],'Star'),
(NULL,'review','review_24h','Pedido de avaliação 24h depois','Follow-up de avaliação','Oi {nome}! 😊 Como foi sua experiência ontem com a {nome_restaurante}?\n\nSe puder, deixe sua avaliação — toda opinião conta! 🌟',ARRAY['{nome}','{nome_restaurante}'],'MessageSquare'),
(NULL,'post_order','thanks','Agradecimento pós-compra','Reforço de relação','Obrigado pelo seu pedido, {nome}! 💚\n\nSua confiança na {nome_restaurante} faz toda a diferença. Volte sempre — temos novidades te esperando!',ARRAY['{nome}','{nome_restaurante}'],'Heart'),
(NULL,'welcome','first_order','Boas-vindas 1º pedido','Pós-primeiro pedido','🎉 {nome}, seja bem-vindo(a) à família {nome_restaurante}!\n\nMuito obrigado pelo seu *primeiro pedido*. Esperamos ter conquistado você! 💚',ARRAY['{nome}','{nome_restaurante}'],'PartyPopper'),
(NULL,'loyalty','invite','Convite ao programa fidelidade','CTA fidelidade','💎 {nome}, você sabia que a {nome_restaurante} tem *programa de fidelidade*?\n\nA cada {orders_required} pedidos, você ganha um benefício especial. Bora começar? 🚀',ARRAY['{nome}','{nome_restaurante}','{orders_required}'],'Award'),
(NULL,'loyalty','near_reward','Já está perto da recompensa!','Faltam X pedidos','🎁 Quase lá, {nome}!\n\nFalta pouquíssimo pra você ganhar sua *recompensa de fidelidade* na {nome_restaurante}. Faz mais um pedido e garanta seu mimo! 💚',ARRAY['{nome}','{nome_restaurante}'],'Trophy'),
(NULL,'post_order','menu_news','Aviso de novidades no cardápio','Lançamento de produto','🆕 {nome}, *novidade fresquinha* no cardápio da {nome_restaurante}!\n\nVem conferir o que preparamos pra você. Vai amar! 😍',ARRAY['{nome}','{nome_restaurante}'],'Sparkles');
