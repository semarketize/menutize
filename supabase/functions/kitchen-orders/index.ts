import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

/**
 * Public endpoint that powers the "Modo Cozinha" TV view.
 *
 * Validates a (slug, code) pair against the restaurants table and returns
 * only the safe fields needed by the kitchen / pickup display — never
 * money, addresses, customer phone, payment status or any sensitive data.
 *
 * No JWT required (registered with verify_jwt=false). Authorization happens
 * here with the kitchen access code stored on the restaurant record.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SAFE_STATUSES = ["pending", "confirmed", "preparing", "ready"] as const;

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return json(405, { error: "method_not_allowed" });
  }

  let body: { slug?: unknown; code?: unknown };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: "invalid_body" });
  }

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim() : "";

  if (!slug || slug.length > 200) return json(400, { error: "invalid_slug" });
  if (!code || code.length > 64) return json(400, { error: "invalid_code" });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) {
    return json(500, { error: "server_misconfigured" });
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Lookup the restaurant — only by slug; we compare the code in code (constant-time-ish).
  const { data: restaurant, error: restErr } = await supabase
    .from("restaurants")
    .select("id, name, kitchen_access_enabled, kitchen_access_code")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (restErr) {
    console.error("[kitchen-orders] restaurant lookup error:", restErr.message);
    return json(500, { error: "lookup_failed" });
  }

  if (!restaurant) {
    return json(404, { error: "restaurant_not_found" });
  }

  if (!restaurant.kitchen_access_enabled || !restaurant.kitchen_access_code) {
    return json(403, { error: "kitchen_disabled" });
  }

  // Constant-time compare to avoid trivial timing leaks on short codes.
  const expected = String(restaurant.kitchen_access_code);
  const provided = code;
  if (expected.length !== provided.length) {
    return json(403, { error: "invalid_code" });
  }
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) {
    mismatch |= expected.charCodeAt(i) ^ provided.charCodeAt(i);
  }
  if (mismatch !== 0) {
    return json(403, { error: "invalid_code" });
  }

  // Pull only safe fields. Never expose phone/address/total/payment data.
  const { data: orders, error: ordersErr } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, order_type, table_number, customer_name, items, notes, scheduled_date, scheduled_time, created_at, cutlery_requested, cutlery_quantity",
    )
    .eq("restaurant_id", restaurant.id)
    .in("status", SAFE_STATUSES as unknown as string[])
    .order("created_at", { ascending: true })
    .limit(200);

  if (ordersErr) {
    console.error("[kitchen-orders] orders query error:", ordersErr.message);
    return json(500, { error: "query_failed" });
  }

  // Strip customer_name down to first word to keep the pickup display friendly
  // without exposing full identity.
  const sanitized = (orders ?? []).map((o) => ({
    ...o,
    customer_name: o.customer_name ? String(o.customer_name).trim().split(/\s+/)[0] : null,
  }));

  return json(200, {
    restaurant: { name: restaurant.name },
    orders: sanitized,
    server_time: new Date().toISOString(),
  });
});