import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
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
const CACHE_TTL_MS = 5 * 60 * 1000;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_MAX = 20;

const cacheByKey = new Map<string, { at: number; payload: unknown }>();
const rateByKey = new Map<string, number[]>();

function checkRate(keyId: string): boolean {
  const now = Date.now();
  const arr = (rateByKey.get(keyId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (arr.length >= RATE_MAX) {
    rateByKey.set(keyId, arr);
    return false;
  }
  arr.push(now);
  rateByKey.set(keyId, arr);
  return true;
}

function isCompleted(o: any): boolean {
  return o.payment_status === "paid" || COMPLETED_STATUS.includes(o.status);
}

function shortHash(s: string): string {
  // sync 16-char hex via simple FNV-1a (deterministic, non-crypto OK for opaque id)
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const bytes = new TextEncoder().encode(s);
  for (const b of bytes) {
    h ^= BigInt(b);
    h = (h * prime) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, "0");
}

function customerExternalId(restaurantId: string, phone: string): string {
  return `cust_${shortHash(`${restaurantId}:${phone}`)}`;
}

function makeDisplayName(name: string | null | undefined, externalId: string): string {
  const trimmed = (name ?? "").trim();
  if (!trimmed) return `Cliente #${externalId.slice(-4)}`;
  const parts = trimmed.split(/\s+/);
  const first = parts[0];
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  if (!last) return first;
  return `${first} ${last[0].toUpperCase()}.`;
}

type BuildOptions = {
  windowDays: number;
  maxCustomers: number;
  maxActivities: number;
  topProducts: number;
  include: Set<string>;
};

async function buildPayload(restaurantId: string, opts: BuildOptions) {
  const now = Date.now();
  const windowMs = opts.windowDays * 86400000;
  const sinceWindow = new Date(now - windowMs).toISOString();
  const since30 = new Date(now - 30 * 86400000).toISOString();
  const since7 = new Date(now - 7 * 86400000).toISOString();
  // For customer aggregation use the larger of 180d or window
  const customersWindowMs = Math.max(windowMs, 180 * 86400000);
  const sinceCustomers = new Date(now - customersWindowMs).toISOString();

  const [catRes, ordersRes, abandonedRes, restRes, loyaltyRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, is_active")
      .eq("restaurant_id", restaurantId)
      .eq("is_active", true),
    supabase
      .from("orders")
      .select("id, total_amount, order_type, payment_status, status, created_at, customer_phone, customer_name, items")
      .eq("restaurant_id", restaurantId)
      .gte("created_at", sinceCustomers)
      .order("created_at", { ascending: false })
      .limit(20000),
    supabase
      .from("abandoned_carts")
      .select("id, subtotal, order_type, customer_phone, created_at")
      .eq("restaurant_id", restaurantId)
      .gte("created_at", sinceWindow)
      .order("created_at", { ascending: false })
      .limit(opts.maxActivities),
    supabase
      .from("restaurants")
      .select("loyalty_enabled")
      .eq("id", restaurantId)
      .maybeSingle(),
    supabase
      .from("loyalty_progress")
      .select("customer_phone, orders_count")
      .eq("restaurant_id", restaurantId),
  ]);

  const categories = catRes.data ?? [];
  const orders = (ordersRes.data ?? []) as any[];
  const abandoned = (abandonedRes.data ?? []) as any[];
  const loyaltyEnabled = !!restRes.data?.loyalty_enabled;
  const loyaltyPhones = new Set(
    (loyaltyRes.data ?? [])
      .filter((l: any) => (l.orders_count ?? 0) > 0)
      .map((l: any) => l.customer_phone),
  );

  // ===== summary =====
  const ordersWindow = orders.filter((o) => o.created_at >= sinceWindow);
  const ordersLast30 = orders.filter((o) => o.created_at >= since30);
  const ordersLast7 = orders.filter((o) => o.created_at >= since7);
  const completed30 = ordersLast30.filter(isCompleted);
  const completed7 = ordersLast7.filter(isCompleted);
  const revenue30 = completed30.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const revenue7 = completed7.reduce((s, o) => s + Number(o.total_amount || 0), 0);
  const avgTicket = completed30.length > 0 ? revenue30 / completed30.length : 0;

  const itemCounts: Record<string, number> = {};
  for (const o of ordersWindow) {
    const items = Array.isArray(o.items) ? o.items : [];
    for (const it of items) {
      const name = (it?.name || it?.product_name || "").toString().trim();
      if (!name) continue;
      const qty = Number(it?.quantity || 1);
      itemCounts[name] = (itemCounts[name] || 0) + qty;
    }
  }
  const topItems = Object.entries(itemCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, qty]) => ({ name, qty }));

  // ===== customers =====
  type Agg = {
    phone: string;
    nameLatest: string | null;
    nameLatestAt: string;
    firstSeen: string;
    lastSeen: string;
    ltv: number;
    typeCounts: Record<string, number>;
  };
  const byPhone = new Map<string, Agg>();
  for (const o of orders) {
    const phone = o.customer_phone;
    if (!phone) continue;
    const cur = byPhone.get(phone) ?? {
      phone,
      nameLatest: null,
      nameLatestAt: "",
      firstSeen: o.created_at,
      lastSeen: o.created_at,
      ltv: 0,
      typeCounts: {},
    };
    if (o.created_at > cur.lastSeen) cur.lastSeen = o.created_at;
    if (o.created_at < cur.firstSeen) cur.firstSeen = o.created_at;
    if (o.customer_name && o.created_at >= cur.nameLatestAt) {
      cur.nameLatest = o.customer_name;
      cur.nameLatestAt = o.created_at;
    }
    if (isCompleted(o)) cur.ltv += Number(o.total_amount || 0);
    if (o.order_type) cur.typeCounts[o.order_type] = (cur.typeCounts[o.order_type] || 0) + 1;
    byPhone.set(phone, cur);
  }

  const aggs = Array.from(byPhone.values()).filter((a) => a.lastSeen >= sinceCustomers);
  const sortedLtv = aggs.map((a) => a.ltv).sort((a, b) => b - a);
  const vipThreshold =
    sortedLtv.length > 0
      ? sortedLtv[Math.max(0, Math.floor(sortedLtv.length * 0.1) - 1)] || sortedLtv[0]
      : Infinity;

  const customers = aggs
    .sort((a, b) => (a.lastSeen < b.lastSeen ? 1 : -1))
    .slice(0, opts.maxCustomers)
    .map((a) => {
      const externalId = customerExternalId(restaurantId, a.phone);
      const lastSeenMs = new Date(a.lastSeen).getTime();
      const ageDays = (now - lastSeenMs) / 86400000;
      let status: "vip" | "active" | "inactive" | "churned";
      if (a.ltv > 0 && a.ltv >= vipThreshold && sortedLtv.length >= 5) status = "vip";
      else if (ageDays <= 30) status = "active";
      else if (ageDays <= 90) status = "inactive";
      else status = "churned";

      const tags: string[] = [];
      const topType = Object.entries(a.typeCounts).sort((x, y) => y[1] - x[1])[0]?.[0];
      if (topType) tags.push(String(topType));
      if (loyaltyEnabled && loyaltyPhones.has(a.phone)) tags.push("loyalty");

      return {
        external_id: externalId,
        display_name: makeDisplayName(a.nameLatest, externalId),
        status,
        lifetime_value: Number(a.ltv.toFixed(2)),
        first_seen_at: a.firstSeen,
        last_seen_at: a.lastSeen,
        tags,
      };
    });

  // ===== recent_activity =====
  const events: any[] = [];
  for (const o of ordersWindow) {
    const itemsArr = Array.isArray(o.items) ? o.items : [];
    const cxId = o.customer_phone ? customerExternalId(restaurantId, o.customer_phone) : "cust_anon";
    events.push({
      external_id: `ord_${o.id}`,
      customer_external_id: cxId,
      type: "order",
      occurred_at: o.created_at,
      value: Number(Number(o.total_amount || 0).toFixed(2)),
      metadata: { items: itemsArr.length, channel: o.order_type ?? "unknown" },
    });
  }
  for (const c of abandoned) {
    const cxId = c.customer_phone ? customerExternalId(restaurantId, c.customer_phone) : "cust_anon";
    events.push({
      external_id: `cart_${c.id}`,
      customer_external_id: cxId,
      type: "cart_abandoned",
      occurred_at: c.created_at,
      value: Number(Number(c.subtotal || 0).toFixed(2)),
      metadata: { items: 0, channel: c.order_type ?? "unknown" },
    });
  }
  events.sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : -1));
  const recent_activity = events.slice(0, opts.maxActivities);

  // ===== products =====
  type ProdAgg = {
    external_id: string;
    name: string;
    orders_count: number;
    revenue: number;
    buyers: Set<string>;
    last_order_at: string;
  };
  const productMap = new Map<string, ProdAgg>();
  for (const o of ordersWindow) {
    const items = Array.isArray(o.items) ? o.items : [];
    const buyer = o.customer_phone
      ? customerExternalId(restaurantId, o.customer_phone)
      : `anon_${o.id}`;
    const seenInOrder = new Set<string>();
    for (const it of items) {
      const rawId = (it?.product_id || it?.id || "").toString().trim();
      const name = (it?.name || it?.product_name || "").toString().trim();
      if (!rawId && !name) continue;
      const key = rawId || `name:${name}`;
      const externalId = rawId ? `p_${shortHash(rawId)}` : `p_${shortHash(`name:${name}`)}`;
      const qty = Number(it?.quantity || 1);
      const unitPrice = Number(it?.price || it?.unit_price || 0);
      const lineRevenue = unitPrice * qty;
      let agg = productMap.get(key);
      if (!agg) {
        agg = {
          external_id: externalId,
          name: name || "Produto",
          orders_count: 0,
          revenue: 0,
          buyers: new Set<string>(),
          last_order_at: o.created_at,
        };
        productMap.set(key, agg);
      }
      if (!seenInOrder.has(key)) {
        agg.orders_count += 1;
        seenInOrder.add(key);
      }
      agg.revenue += lineRevenue;
      agg.buyers.add(buyer);
      if (o.created_at > agg.last_order_at) agg.last_order_at = o.created_at;
    }
  }
  const allProducts = Array.from(productMap.values()).sort(
    (a, b) => b.revenue - a.revenue,
  );
  const topN = allProducts.slice(0, opts.topProducts);
  const rest = allProducts.slice(opts.topProducts);
  const products = topN.map((p) => ({
    external_id: p.external_id,
    name: p.name,
    orders_count: p.orders_count,
    revenue: Number(p.revenue.toFixed(2)),
    unique_buyers: p.buyers.size,
    last_order_at: p.last_order_at,
  }));
  if (rest.length > 0) {
    const otherBuyers = new Set<string>();
    let otherOrders = 0;
    let otherRevenue = 0;
    let otherLast = rest[0].last_order_at;
    for (const p of rest) {
      otherOrders += p.orders_count;
      otherRevenue += p.revenue;
      for (const b of p.buyers) otherBuyers.add(b);
      if (p.last_order_at > otherLast) otherLast = p.last_order_at;
    }
    products.push({
      external_id: "__other__",
      name: `Outros (${rest.length} produtos)`,
      is_other: true,
      orders_count: otherOrders,
      revenue: Number(otherRevenue.toFixed(2)),
      unique_buyers: otherBuyers.size,
      last_order_at: otherLast,
    } as any);
  }

  const out: Record<string, unknown> = { app: "menutize" };
  if (opts.include.has("summary")) {
    out.summary = {
      active_menus: categories.length,
      orders_last_7d: ordersLast7.length,
      orders_last_30d: ordersLast30.length,
      revenue_last_7d: Number(revenue7.toFixed(2)),
      revenue_last_30d: Number(revenue30.toFixed(2)),
      average_ticket: Number(avgTicket.toFixed(2)),
      top_items: topItems,
      window_days: opts.windowDays,
    };
  }
  if (opts.include.has("customers")) out.customers = customers;
  if (opts.include.has("recent_activity")) out.recent_activity = recent_activity;
  if (opts.include.has("products")) out.products = products;
  return out;
}

const DEFAULT_INCLUDE = ["summary", "customers", "recent_activity", "products"];

function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function parseInclude(v: unknown): Set<string> {
  if (Array.isArray(v)) return new Set(v.map((x) => String(x)));
  if (typeof v === "string" && v.trim()) {
    return new Set(v.split(",").map((s) => s.trim()).filter(Boolean));
  }
  return new Set(DEFAULT_INCLUDE);
}

async function parseOptions(req: Request): Promise<BuildOptions> {
  let raw: Record<string, unknown> = {};
  if (req.method === "POST") {
    try {
      const body = await req.json();
      if (body && typeof body === "object") raw = body as Record<string, unknown>;
    } catch (_) {
      // ignore invalid JSON; fall back to defaults
    }
  } else {
    const url = new URL(req.url);
    raw = Object.fromEntries(url.searchParams.entries());
  }
  return {
    windowDays: clampInt(raw.window_days, 30, 1, 365),
    maxCustomers: clampInt(raw.max_customers, 200, 1, 5000),
    maxActivities: clampInt(raw.max_activities, 500, 1, 20000),
    topProducts: clampInt(raw.top_products, 5, 1, 50),
    include: parseInclude(raw.include),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405);
  }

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

    if (!checkRate(keyRow.id)) {
      return json({ error: "rate_limited" }, 429);
    }

    const opts = await parseOptions(req);

    supabase
      .from("external_api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", keyRow.id)
      .then(() => {});

    const cacheKey = `${keyRow.id}|${opts.windowDays}|${opts.maxCustomers}|${opts.maxActivities}|${opts.topProducts}|${[...opts.include].sort().join(",")}`;
    const cached = cacheByKey.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      return json(cached.payload);
    }

    const payload = await buildPayload(keyRow.restaurant_id, opts);
    cacheByKey.set(cacheKey, { at: Date.now(), payload });
    return json(payload);
  } catch (err) {
    console.error("[app-context] error", err);
    return json({ error: "internal_error", message: (err as Error).message }, 500);
  }
});
