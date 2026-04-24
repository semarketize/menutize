-- 1) Adicionar colunas para rastrear origem e idempotência
ALTER TABLE public.cash_movements
  ADD COLUMN IF NOT EXISTS order_id uuid NULL,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';

-- 2) Permitir operator_id nulo (movimentação automática do sistema)
ALTER TABLE public.cash_movements
  ALTER COLUMN operator_id DROP NOT NULL;

-- 3) Índice único parcial — garante 1 movimento por (caixa, pedido) quando vier de pagamento online
CREATE UNIQUE INDEX IF NOT EXISTS cash_movements_register_order_uniq
  ON public.cash_movements (cash_register_id, order_id)
  WHERE order_id IS NOT NULL;

-- 4) Índice auxiliar para queries por pedido
CREATE INDEX IF NOT EXISTS cash_movements_order_id_idx
  ON public.cash_movements (order_id)
  WHERE order_id IS NOT NULL;

-- 5) Atualizar RLS para permitir o serviço (service role) inserir movimentos automáticos sem operator
-- A política existente "Admins can manage own cash movements" e "Operators can manage own cash movements"
-- continuam ativas. Adicionamos uma policy que permite inserts/selects do service_role naturalmente
-- (service_role bypassa RLS), mas garantimos que o admin do restaurante consegue ver os movimentos
-- automáticos via a policy existente que filtra por restaurant_id do cash_register.
-- Nada extra precisa ser criado pois service_role bypassa RLS por padrão.