
ALTER TABLE public.whatsapp_message_templates
  DROP CONSTRAINT IF EXISTS whatsapp_templates_category_check;

ALTER TABLE public.whatsapp_message_templates
  ADD CONSTRAINT whatsapp_templates_category_check
  CHECK (category IN (
    'coupon',
    'reactivation',
    'seasonal',
    'post_order',
    'welcome',
    'loyalty',
    'review',
    'order_status',
    'payment',
    'cart_recovery'
  ));
