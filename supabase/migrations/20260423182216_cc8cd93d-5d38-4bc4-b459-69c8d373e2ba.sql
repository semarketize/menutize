DROP POLICY IF EXISTS "System can insert payment transactions" ON public.payment_transactions;

CREATE POLICY "System can insert payment transactions"
ON public.payment_transactions
FOR INSERT
TO anon, authenticated
WITH CHECK (
  provider IS NOT NULL
  AND amount_gross >= 0
  AND amount_net >= 0
  AND restaurant_id IS NOT NULL
  AND order_id IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.orders o
    WHERE o.id = payment_transactions.order_id
      AND o.restaurant_id = payment_transactions.restaurant_id
  )
);