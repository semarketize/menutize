-- Configuração de talheres no restaurante
ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS cutlery_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS cutlery_ask_quantity boolean NOT NULL DEFAULT true;

-- Resposta do cliente sobre talheres no pedido
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS cutlery_requested boolean,
  ADD COLUMN IF NOT EXISTS cutlery_quantity integer;