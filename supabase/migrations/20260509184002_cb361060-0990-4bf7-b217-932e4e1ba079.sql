-- =====================================================================
-- create_public_order: SECURITY DEFINER RPC for safe public order creation
-- Recomputes subtotal, options, delivery_fee, discount, total on the server
-- =====================================================================

CREATE OR REPLACE FUNCTION public.create_public_order(
  p_restaurant_id      uuid,
  p_order_type         order_type,
  p_items              jsonb,
  p_customer           jsonb DEFAULT '{}'::jsonb,
  p_delivery           jsonb DEFAULT NULL,
  p_table_number       text  DEFAULT NULL,
  p_notes              text  DEFAULT NULL,
  p_payment_method     payment_method DEFAULT NULL,
  p_payment_details    jsonb DEFAULT NULL,
  p_coupon_code        text  DEFAULT NULL,
  p_scheduled_date     date  DEFAULT NULL,
  p_scheduled_time     text  DEFAULT NULL,
  p_cutlery            jsonb DEFAULT NULL,
  p_wants_online       boolean DEFAULT false,
  p_client_total       numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_restaurant   public.restaurants%ROWTYPE;
  v_item         jsonb;
  v_product      public.products%ROWTYPE;
  v_qty          integer;
  v_eff_price    numeric;
  v_opt          jsonb;
  v_opt_name     text;
  v_opt_price    numeric;
  v_options_sum  numeric;
  v_canonical_options jsonb;
  v_combo_items  jsonb;
  v_canonical_items   jsonb := '[]'::jsonb;
  v_subtotal     numeric := 0;
  v_item_total   numeric;
  v_delivery_fee numeric := 0;
  v_zone_name    text;
  v_zone         jsonb;
  v_zone_found   boolean;
  v_discount     numeric := 0;
  v_coupon_id    uuid := NULL;
  v_coupon_res   jsonb;
  v_total        numeric;
  v_dow          integer;
  v_active_today boolean;
  v_phone        text;
  v_email        text;
  v_cpf          text;
  v_birth        date;
  v_address      text;
  v_pay_details  jsonb;
  v_pay_status   payment_status := NULL;
  v_pay_provider payment_gateway_provider := NULL;
  v_inserted     public.orders%ROWTYPE;
  v_cutlery_req  boolean := NULL;
  v_cutlery_qty  integer := NULL;
BEGIN
  -- 1. Restaurant validation
  IF p_restaurant_id IS NULL THEN
    RAISE EXCEPTION 'restaurant_id obrigatório' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_restaurant FROM public.restaurants WHERE id = p_restaurant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Restaurante não encontrado' USING ERRCODE = 'no_data_found';
  END IF;

  IF p_order_type IS NULL THEN
    RAISE EXCEPTION 'order_type obrigatório' USING ERRCODE = 'check_violation';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Pedido deve conter ao menos 1 item' USING ERRCODE = 'check_violation';
  END IF;

  IF jsonb_array_length(p_items) > 200 THEN
    RAISE EXCEPTION 'Quantidade de itens excede o limite' USING ERRCODE = 'check_violation';
  END IF;

  v_dow := EXTRACT(dow FROM (now() AT TIME ZONE 'America/Sao_Paulo'))::integer;

  -- 2. Recompute each item using DB prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := COALESCE(
      NULLIF(v_item->>'quantity','')::integer,
      NULLIF(v_item->>'qty','')::integer,
      1
    );
    IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 999 THEN
      RAISE EXCEPTION 'Quantidade inválida' USING ERRCODE = 'check_violation';
    END IF;

    SELECT * INTO v_product FROM public.products
      WHERE id = COALESCE(
              NULLIF(v_item->>'productId','')::uuid,
              NULLIF(v_item->>'product_id','')::uuid,
              NULLIF(v_item->>'id','')::uuid
            )
        AND restaurant_id = p_restaurant_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto não encontrado ou não pertence ao restaurante' USING ERRCODE = 'no_data_found';
    END IF;

    IF v_product.is_active IS NOT TRUE OR COALESCE(v_product.is_paused, false) THEN
      RAISE EXCEPTION 'Produto % indisponível', v_product.name USING ERRCODE = 'check_violation';
    END IF;

    IF v_product.stock_enabled IS TRUE
       AND v_product.stock_quantity IS NOT NULL
       AND v_product.stock_quantity < v_qty THEN
      RAISE EXCEPTION 'Estoque insuficiente para %', v_product.name USING ERRCODE = 'check_violation';
    END IF;

    -- Effective price (sale if active today)
    v_active_today := false;
    IF v_product.is_on_sale IS TRUE AND v_product.sale_price IS NOT NULL AND v_product.sale_price > 0 THEN
      IF COALESCE(v_product.sale_always_active, true) THEN
        v_active_today := true;
      ELSIF v_dow = ANY(COALESCE(v_product.sale_days_of_week, ARRAY[]::integer[])) THEN
        v_active_today := true;
      END IF;
    END IF;
    v_eff_price := CASE WHEN v_active_today THEN v_product.sale_price ELSE v_product.price END;

    -- Options: lookup price by name in product.option_groups
    v_options_sum := 0;
    v_canonical_options := '[]'::jsonb;
    IF jsonb_typeof(v_item->'options') = 'array' THEN
      FOR v_opt IN SELECT * FROM jsonb_array_elements(v_item->'options')
      LOOP
        v_opt_name := COALESCE(v_opt->>'name', '');
        IF v_opt_name = '' THEN CONTINUE; END IF;
        SELECT COALESCE((opt->>'price')::numeric, 0)
          INTO v_opt_price
          FROM jsonb_array_elements(COALESCE(v_product.option_groups, '[]'::jsonb)) AS grp,
               jsonb_array_elements(COALESCE(grp->'options', '[]'::jsonb)) AS opt
         WHERE opt->>'name' = v_opt_name
         LIMIT 1;
        IF v_opt_price IS NULL THEN
          -- Option not found in product config: ignore its price (treat as 0)
          v_opt_price := 0;
        END IF;
        v_options_sum := v_options_sum + v_opt_price;
        v_canonical_options := v_canonical_options || jsonb_build_array(
          jsonb_build_object('name', v_opt_name, 'price', v_opt_price)
        );
      END LOOP;
    END IF;

    -- Combo items: bundled, no extra price; preserve identity for kitchen display
    v_combo_items := '[]'::jsonb;
    IF jsonb_typeof(v_item->'comboItems') = 'array' THEN
      v_combo_items := v_item->'comboItems';
    ELSIF jsonb_typeof(v_item->'combo_items') = 'array' THEN
      v_combo_items := v_item->'combo_items';
    END IF;

    v_item_total := (v_eff_price + v_options_sum) * v_qty;
    v_subtotal := v_subtotal + v_item_total;

    v_canonical_items := v_canonical_items || jsonb_build_array(jsonb_build_object(
      'product_id', v_product.id,
      'productId',  v_product.id,
      'name',       v_product.name,
      'price',      v_eff_price,
      'quantity',   v_qty,
      'options',    v_canonical_options,
      'comboItems', v_combo_items,
      'notes',      NULLIF(v_item->>'notes','')
    ));
  END LOOP;

  v_subtotal := ROUND(v_subtotal, 2);

  -- 3. Delivery fee from selected zone (server lookup)
  IF p_order_type = 'delivery' THEN
    v_zone_name := NULLIF(p_delivery->>'zone_name', '');
    v_zone_found := false;
    IF v_zone_name IS NOT NULL THEN
      SELECT z, true
        INTO v_zone, v_zone_found
        FROM jsonb_array_elements(COALESCE(v_restaurant.delivery_zones, '[]'::jsonb)) AS z
       WHERE z->>'name' = v_zone_name
       LIMIT 1;
      IF v_zone_found THEN
        v_delivery_fee := COALESCE((v_zone->>'fee')::numeric, 0);
      END IF;
    END IF;
    -- Fallback: if no zones configured at all, accept fee=0 (admin must configure)
    IF NOT v_zone_found AND COALESCE(jsonb_array_length(v_restaurant.delivery_zones), 0) = 0 THEN
      v_delivery_fee := 0;
    ELSIF NOT v_zone_found THEN
      RAISE EXCEPTION 'Selecione uma região de entrega válida' USING ERRCODE = 'check_violation';
    END IF;

    -- Minimum order
    IF v_restaurant.minimum_order_value IS NOT NULL
       AND v_restaurant.minimum_order_value > 0
       AND v_subtotal < v_restaurant.minimum_order_value THEN
      RAISE EXCEPTION 'Pedido mínimo de R$ %', v_restaurant.minimum_order_value
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- 4. Coupon discount (server-validated)
  IF p_coupon_code IS NOT NULL AND length(btrim(p_coupon_code)) > 0 THEN
    v_coupon_res := public.validate_coupon(p_restaurant_id, btrim(p_coupon_code), v_subtotal);
    IF (v_coupon_res->>'valid')::boolean IS TRUE THEN
      v_discount  := COALESCE((v_coupon_res->>'discount')::numeric, 0);
      v_coupon_id := NULLIF(v_coupon_res->>'coupon_id','')::uuid;
    ELSE
      RAISE EXCEPTION 'Cupom inválido: %', COALESCE(v_coupon_res->>'error','desconhecido')
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  v_total := GREATEST(0, ROUND(v_subtotal - v_discount + v_delivery_fee, 2));

  -- Optional sanity check (defense in depth, not authoritative)
  IF p_client_total IS NOT NULL AND ABS(p_client_total - v_total) > 0.05 THEN
    -- Log silently; do not reject — server total wins.
    RAISE NOTICE 'create_public_order: client_total % differs from server_total %', p_client_total, v_total;
  END IF;

  -- 5. Sanitize customer / delivery
  v_phone := NULLIF(btrim(p_customer->>'phone'), '');
  v_email := lower(NULLIF(btrim(p_customer->>'email'), ''));
  v_cpf   := regexp_replace(COALESCE(p_customer->>'cpf',''), '\D', '', 'g');
  IF v_cpf = '' THEN v_cpf := NULL; END IF;
  BEGIN
    v_birth := NULLIF(p_customer->>'birthdate','')::date;
  EXCEPTION WHEN others THEN v_birth := NULL;
  END;

  IF p_order_type = 'delivery' THEN
    v_address := btrim(concat_ws(', ',
      NULLIF(p_delivery->>'street',''),
      NULLIF(p_delivery->>'number',''),
      NULLIF(p_delivery->>'complement',''),
      NULLIF(p_delivery->>'neighborhood','')
    ));
  END IF;

  -- Cutlery
  IF p_cutlery IS NOT NULL THEN
    v_cutlery_req := COALESCE((p_cutlery->>'requested')::boolean, false);
    IF v_cutlery_req THEN
      v_cutlery_qty := LEAST(20, GREATEST(1, COALESCE((p_cutlery->>'quantity')::integer, 1)));
    END IF;
  END IF;

  -- Payment metadata
  v_pay_details := p_payment_details;
  IF p_wants_online IS TRUE THEN
    v_pay_status   := 'awaiting_payment';
    v_pay_provider := 'pagarme';
  END IF;

  -- 6. Insert canonical order
  INSERT INTO public.orders (
    restaurant_id, order_type, items, subtotal, delivery_fee, total_amount,
    customer_name, customer_phone, customer_cpf, customer_email, customer_birthdate,
    delivery_address, delivery_street, delivery_number, delivery_complement,
    delivery_neighborhood, delivery_cep, delivery_city, delivery_state,
    table_number, notes, status,
    payment_method, payment_details, payment_status, payment_gateway_provider,
    scheduled_date, scheduled_time, cutlery_requested, cutlery_quantity
  ) VALUES (
    p_restaurant_id, p_order_type, v_canonical_items, v_subtotal, v_delivery_fee, v_total,
    NULLIF(btrim(p_customer->>'name'),''), v_phone, v_cpf, v_email, v_birth,
    CASE WHEN p_order_type='delivery' THEN NULLIF(v_address,'') END,
    CASE WHEN p_order_type='delivery' THEN NULLIF(p_delivery->>'street','') END,
    CASE WHEN p_order_type='delivery' THEN NULLIF(p_delivery->>'number','') END,
    CASE WHEN p_order_type='delivery' THEN NULLIF(p_delivery->>'complement','') END,
    CASE WHEN p_order_type='delivery' THEN NULLIF(p_delivery->>'neighborhood','') END,
    CASE WHEN p_order_type='delivery' THEN NULLIF(p_delivery->>'cep','') END,
    CASE WHEN p_order_type='delivery' THEN NULLIF(p_delivery->>'city','') END,
    CASE WHEN p_order_type='delivery' THEN upper(NULLIF(p_delivery->>'state','')) END,
    CASE WHEN p_order_type='dine_in' THEN NULLIF(p_table_number,'') END,
    NULLIF(p_notes,''),
    'pending'::order_status,
    p_payment_method, v_pay_details, v_pay_status, v_pay_provider,
    p_scheduled_date, NULLIF(p_scheduled_time,''),
    v_cutlery_req, v_cutlery_qty
  )
  RETURNING * INTO v_inserted;

  -- 7. Mark coupon usage
  IF v_coupon_id IS NOT NULL THEN
    PERFORM public.use_coupon(v_coupon_id);
  END IF;

  RETURN jsonb_build_object(
    'id',             v_inserted.id,
    'order_number',   v_inserted.order_number,
    'display_number', v_inserted.display_number,
    'subtotal',       v_subtotal,
    'delivery_fee',   v_delivery_fee,
    'discount',       v_discount,
    'total_amount',   v_total,
    'coupon_id',      v_coupon_id,
    'payment_status', v_pay_status,
    'created_at',     v_inserted.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_order(
  uuid, order_type, jsonb, jsonb, jsonb, text, text, payment_method, jsonb,
  text, date, text, jsonb, boolean, numeric
) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.create_public_order(
  uuid, order_type, jsonb, jsonb, jsonb, text, text, payment_method, jsonb,
  text, date, text, jsonb, boolean, numeric
) TO anon, authenticated;

COMMENT ON FUNCTION public.create_public_order(
  uuid, order_type, jsonb, jsonb, jsonb, text, text, payment_method, jsonb,
  text, date, text, jsonb, boolean, numeric
) IS 'Cria um pedido público recalculando preços de produtos, opções, taxa de entrega e desconto de cupom no servidor. Bloqueia tampering de valor pelo cliente.';