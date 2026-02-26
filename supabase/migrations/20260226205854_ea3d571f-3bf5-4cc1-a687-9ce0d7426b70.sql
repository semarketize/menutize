
-- Drop the overly permissive insert policy
DROP POLICY "Public can create orders" ON public.orders;

-- More restrictive: only allow inserting with pending status
CREATE POLICY "Public can create orders with pending status" ON public.orders 
  FOR INSERT 
  WITH CHECK (status = 'pending');
