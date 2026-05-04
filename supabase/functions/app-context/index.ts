import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

const COMPLETED_STATUS = ["delivered", "completed", "ready", "out_for_delivery"];

function topN<T extends string | number>(counts: Record<string, number>, n: number) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));
}

const WEEKDAY_LABELS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

async function buildSummary(restaurantId: string) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [restaurantRes, ordersRes, productsRes, abandonedRes, couponsRes, priorPhonesRes] = await Promise.all([
    supabase
      .from("restaurants")
      .select(
        "name, slug, description, working_hours, delivery_mode, minimum_order_value, loyalty_enabled, loyalty_orders_required, loyalty_discount_type, loyalty_discount_value, payment_methods",
      )
      .eq("id", restaurantId)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("total_amount, order_type, payment_method, payment_status, status, created_at, customer_phone, items")
      .eq("restaurant_id", restaurantId)
      .gte("created_at", since),
    supabase
      .from("products")
      .select("id, category_id, is_on_sale, is_featured, is_active")
      .eq("restaurant_id", restaurantId),
    supabase
      .from("abandoned_carts")
      .select("subtotal, recovered, created_at")
      .eq("restaurant_id", restaurantId)
      .gte("created_at", since),
    supabase
      .from("coupons")
      .select("is_active, expires_at, used_count, created_at")
      .eq("restaurant_id", restaurantId),
    supabase
      .from("orders")
      .select("customer_phone")
      .eq("restaurant_id", restaurantId)
      .lt("created_at", since)
      .not("customer_phone", "is", null),
  ]);

  const restaurant = restaurantRes.data ?? {};
  const orders = ordersRes.data ?? [];
  const products = productsRes.data ?? [];
  const abandoned = abandonedRes.data ?? [];
  const coupons = couponsRes.data ?? [];
  const priorPhones = new Set((priorPhonesRes.data ?? []).map((r: any) => r.customer_phone).filter(Boolean));

  // Orders aggregates
  const completed = orders.filter(
    (o: any) => o.payment_status === "paid" || COMPLETED_STATUS.includes(o.status),
  );
  const revenueTotal = completed.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0);
  const totalOrders = orders.length;
  const ordersByType: Record<string, number> = {};
  const ordersByPayment: Record<string, number> = {};
  const hourCounts: Record<string, number> = {};
  const dowCounts: Record<string, number> = {};
  const productSales: Record<string, { name: string; quantity: number }> = {};
  const phonesIn30d = new Set<string>();
  const phonesNew = new Set<string>();

  for (const o of orders as any[]) {
    if (o.order_type) ordersByType[o.order_type] = (ordersByType[o.order_type] || 0) + 1;
    if (o.payment_method) ordersByPayment[o.payment_method] = (ordersByPayment[o.payment_method] || 0) + 1;
    const d = new Date(o.created_at);
    hourCounts[d.getUTCHours()] = (hourCounts[d.getUTCHours()] || 0) + 1;
    dowCounts[d.getUTCDay()] = (dowCounts[d.getUTCDay()] || 0) + 1;
    if (o.customer_phone) {
      phonesIn30d.add(o.customer_phone);
      if (!priorPhones.has(o.customer_phone)) phonesNew.add(o.customer_phone);
    }
    const items = Array.isArray(o.items) ? o.items : [];
    for (const it of items) {
      const pid = it.product_id || it.id;
      if (!pid) continue;
      const name = it.name || it.product_name || "Produto";
      const qty = Number(it.quantity || 1);
      const cur = productSales[pid] || { name, quantity: 0 };
      cur.quantity += qty;
      cur.name = name;
      productSales[pid] = cur;
    }
  }

  const top5 = Object.values(productSales)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const activeProducts = products.filter((p: any) => p.is_active);
  const activeCategories = new Set(activeProducts.map((p: any) => p.category_id).filter(Boolean)).size;

  const now = Date.now();
  const activeCoupons = coupons.filter(
    (c: any) => c.is_active && (!c.expires_at || new Date(c.expires_at).getTime() > now),
  ).length;
  const couponsCreatedIn30d = coupons.filter((c: any) => new Date(c.created_at).getTime() >= now - 30 * 86400000);
  const totalRedemptions30d = couponsCreatedIn30d.reduce((s: number, c: any) => s + (c.used_count || 0), 0);

  const abandonedCount = abandoned.length;
  const abandonedValueTotal = abandoned.reduce((s: number, a: any) => s + Number(a.subtotal || 0), 0);
  const recovered = abandoned.filter((a: any) => a.recovered).length;
  const recoveryRate = abandonedCount > 0 ? recovered / abandonedCount : 0;

  const peakHours = topN(hourCounts, 3).map((h) => ({ hour_utc: Number(h.key), orders: h.count }));
  const peakWeekdays = topN(dowCounts, 3).map((d) => ({
    weekday: WEEKDAY_LABELS[Number(d.key)] ?? String(d.key),
    orders: d.count,
  }));

  return {
    restaurant: {
      name: restaurant.name ?? null,
      slug: restaurant.slug ?? null,
      description: restaurant.description ?? null,
      working_hours: restaurant.working_hours ?? null,
      delivery_mode: restaurant.delivery_mode ?? null,
      minimum_order_value: restaurant.minimum_order_value ?? null,
      loyalty_enabled: !!restaurant.loyalty_enabled,
      payment_methods: restaurant.payment_methods ?? [],
    },
    orders_30d: {
      total_orders: totalOrders,
      revenue_total: Number(revenueTotal.toFixed(2)),
      average_ticket: completed.length > 0 ? Number((revenueTotal / completed.length).toFixed(2)) : 0,
      orders_by_type: ordersByType,
      orders_by_payment: ordersByPayment,
      peak_hours: peakHours,
      peak_weekdays: peakWeekdays,
      new_vs_returning: {
        new_customers: phonesNew.size,
        returning_customers: phonesIn30d.size - phonesNew.size,
        unique_customers: phonesIn30d.size,
      },
    },
    menu: {
      total_products: products.length,
      active_categories: activeCategories,
      top_5_selling: top5,
      products_on_sale: products.filter((p: any) => p.is_on_sale).length,
      featured_count: products.filter((p: any) => p.is_featured).length,
    },
    abandoned_carts_30d: {
      abandoned_count: abandonedCount,
      abandoned_value_total: Number(abandonedValueTotal.toFixed(2)),
      recovery_rate: Number(recoveryRate.toFixed(4)),
    },
    coupons: {
      active_coupons_count: activeCoupons,
      total_redemptions_30d: totalRedemptions30d,
    },
    loyalty: restaurant.loyalty_enabled
      ? {
          loyalty_orders_required: restaurant.loyalty_orders_required,
          loyalty_discount_type: restaurant.loyalty_discount_type,
          loyalty_discount_value: restaurant.loyalty_discount_value,
        }
      : null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const auth = req.headers.get("Authorization") || req.headers.get("authorization") || "";
    if (!auth.toLowerCase().startsWith("bearer ")) {
      return json({ error: "missing_bearer_token" }, 401);
    }
    const apiKey = auth.slice(7).trim();
    if (!apiKey) return json({ error: "missing_bearer_token" }, 401);

    const keyHash = await sha256Hex(apiKey);
    const { data: keyRow, error: keyErr } = await supabase
      .from("external_api_keys")
      .select("id, restaurant_id, revoked_at")
      .eq("key_hash", keyHash)
      .maybeSingle();

    if (keyErr || !keyRow || keyRow.revoked_at) {
      return json({ error: "invalid_or_revoked_key" }, 401);
    }

    // fire-and-forget last_used_at
    supabase
      .from("external_api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyRow.id)
      .then(() => {});

    const summary = await buildSummary(keyRow.restaurant_id);

    return json({
      app: "menutize",
      generated_at: new Date().toISOString(),
      summary,
    });
  } catch (err) {
    console.error("[app-context] error", err);
    return json({ error: "internal_error", message: (err as Error).message }, 500);
  }
});