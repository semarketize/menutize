-- GIN index on items jsonb to accelerate jsonb_array_elements expansion
CREATE INDEX IF NOT EXISTS idx_orders_items_gin
  ON public.orders USING GIN (items);

-- Composite index (idempotent) to support window scans
CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created_at
  ON public.orders (restaurant_id, created_at DESC);

-- Aggregation function: top N products by revenue within window + aggregated "other" row.
CREATE OR REPLACE FUNCTION public.app_context_product_stats(
  p_restaurant_id uuid,
  p_since timestamptz,
  p_top_n int
)
RETURNS TABLE (
  external_id text,
  name text,
  orders_count bigint,
  revenue numeric,
  unique_buyers bigint,
  last_order_at timestamptz,
  is_other boolean,
  other_products_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_top int := GREATEST(1, LEAST(COALESCE(p_top_n, 5), 50));
BEGIN
  RETURN QUERY
  WITH expanded AS (
    SELECT
      o.id            AS order_id,
      o.created_at    AS order_at,
      o.customer_phone,
      COALESCE(NULLIF(item->>'product_id',''), NULLIF(item->>'id',''),
               'name:' || COALESCE(item->>'name', item->>'product_name', '')) AS product_key,
      COALESCE(NULLIF(item->>'name',''), NULLIF(item->>'product_name',''), 'Produto') AS product_name,
      COALESCE((item->>'quantity')::numeric, 1) AS qty,
      COALESCE((item->>'price')::numeric, (item->>'unit_price')::numeric, 0) AS unit_price
    FROM public.orders o
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END
    ) AS item
    WHERE o.restaurant_id = p_restaurant_id
      AND o.created_at >= p_since
  ),
  per_product AS (
    SELECT
      product_key,
      MAX(product_name) AS product_name,
      COUNT(DISTINCT order_id)::bigint                          AS orders_count,
      SUM(qty * unit_price)                                     AS revenue,
      COUNT(DISTINCT COALESCE(customer_phone, order_id::text))::bigint AS unique_buyers,
      MAX(order_at)                                             AS last_order_at
    FROM expanded
    GROUP BY product_key
  ),
  ranked AS (
    SELECT
      p.*,
      ROW_NUMBER() OVER (ORDER BY p.revenue DESC NULLS LAST, p.orders_count DESC) AS rn
    FROM per_product p
  ),
  top_rows AS (
    SELECT
      'p_' || substr(md5(product_key), 1, 16) AS external_id,
      product_name                            AS name,
      orders_count,
      ROUND(COALESCE(revenue, 0), 2)          AS revenue,
      unique_buyers,
      last_order_at,
      false                                   AS is_other,
      0::bigint                               AS other_products_count
    FROM ranked
    WHERE rn <= v_top
  ),
  other_rows AS (
    SELECT
      '__other__'                                                   AS external_id,
      'Outros (' || COUNT(*)::text || ' produtos)'                  AS name,
      COALESCE(SUM(orders_count), 0)::bigint                        AS orders_count,
      ROUND(COALESCE(SUM(revenue), 0), 2)                           AS revenue,
      -- approximate unique buyers (sum of per-product distinct buyers)
      COALESCE(SUM(unique_buyers), 0)::bigint                       AS unique_buyers,
      MAX(last_order_at)                                            AS last_order_at,
      true                                                          AS is_other,
      COUNT(*)::bigint                                              AS other_products_count
    FROM ranked
    WHERE rn > v_top
    HAVING COUNT(*) > 0
  )
  SELECT * FROM top_rows
  UNION ALL
  SELECT * FROM other_rows
  ORDER BY is_other ASC, revenue DESC NULLS LAST;
END;
$$;

-- Allow service_role and authenticated to execute (function is SECURITY DEFINER but scoped by argument)
REVOKE ALL ON FUNCTION public.app_context_product_stats(uuid, timestamptz, int) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_context_product_stats(uuid, timestamptz, int) TO service_role, authenticated, anon;