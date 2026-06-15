import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
import { z } from "npm:zod@3.23.8";

const BodySchema = z.object({
  restaurant_id: z.string().uuid(),
  mode: z.enum(["by_phone", "by_ids", "autofill"]).optional(),
  phone: z.string().max(40).optional().nullable(),
  ids: z.array(z.string().uuid()).max(50).optional(),
}).strict();

// In-memory rate limiter for the `autofill` mode to slow PII enumeration.
// Three layers run in parallel — the first to trip blocks the request:
//   1. per IP+phone — 3 attempts / 10 min (stops "did this number order?" probes)
//   2. per IP+restaurant — 8 attempts / 10 min (stops sweeping many phones from one IP)
//   3. per restaurant — 200 attempts / day (caps a botnet sweep with many IPs)
type Bucket = { count: number; resetAt: number };
const autofillByPhone = new Map<string, Bucket>();
const autofillByIp = new Map<string, Bucket>();
const autofillByRestaurantDay = new Map<string, Bucket>();
function bump(map: Map<string, Bucket>, key: string, windowMs: number, max: number): boolean {
  const now = Date.now();
  const cur = map.get(key);
  if (!cur || cur.resetAt < now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (cur.count >= max) return false;
  cur.count += 1;
  return true;
}
function checkAutofillRate(ip: string, restaurantId: string, digits: string): boolean {
  const TEN_MIN = 10 * 60 * 1000;
  const ONE_DAY = 24 * 60 * 60 * 1000;
  if (!bump(autofillByPhone, `${ip}|${digits}`, TEN_MIN, 3)) return false;
  if (!bump(autofillByIp, `${ip}|${restaurantId}`, TEN_MIN, 8)) return false;
  if (!bump(autofillByRestaurantDay, `${restaurantId}`, ONE_DAY, 200)) return false;
  return true;
}

// Public function: cardápio é acessado de múltiplos domínios (Lovable preview,
// publicado, domínios customizados de restaurantes), então CORS aberto.
Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const clientIp =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      "unknown";
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const parsedBody = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsedBody.success) {
      return new Response(
        JSON.stringify({ error: "invalid_payload", details: parsedBody.error.flatten() }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const { restaurant_id, phone, mode, ids } = parsedBody.data;
    console.log("[search-orders-by-phone] request:", {
      restaurant_id,
      mode: mode || "by_phone",
      has_phone: !!phone,
      ids_count: Array.isArray(ids) ? ids.length : 0,
    });

    if (!restaurant_id) {
      return new Response(
        JSON.stringify({ error: "restaurant_id is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!UUID_RE.test(restaurant_id)) {
      return new Response(
        JSON.stringify({ error: "Invalid restaurant_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // mode === "by_ids" doesn't require phone
    const isByIds = mode === "by_ids";
    let digits = "";
    if (!isByIds) {
      if (!phone) {
        return new Response(
          JSON.stringify({ error: "phone is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      digits = String(phone).replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 11) {
        return new Response(
          JSON.stringify({ error: "Invalid phone number" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // mode === "by_ids" → fetch a list of orders by ids, scoped to restaurant.
    // Used by /meus-pedidos to hydrate orders saved in localStorage.
    if (isByIds) {
      if (!Array.isArray(ids) || ids.length === 0) {
        return new Response(JSON.stringify({ orders: [] }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const validIds = (ids as unknown[])
        .filter((x): x is string => typeof x === "string" && UUID_RE.test(x))
        .slice(0, 50);

      if (validIds.length === 0) {
        return new Response(JSON.stringify({ orders: [] }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data, error } = await serviceClient
        .from("orders")
        .select("id, order_number, status, total_amount, created_at, order_type")
        .eq("restaurant_id", restaurant_id)
        .in("id", validIds)
        .order("created_at", { ascending: false });
      if (error) throw error;

      return new Response(JSON.stringify({ orders: data || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // mode === "autofill" → return only the most recent order's customer/address
    // fields for the checkout autofill flow (no order list leaks).
    if (mode === "autofill") {
      // Rate-limit to slow phone-number enumeration. Returns empty profile on
      // exhaustion so the UX gracefully falls back to manual entry.
      if (!checkAutofillRate(clientIp, restaurant_id, digits)) {
        console.warn("[search-orders-by-phone] autofill rate-limited", {
          ip: clientIp,
          restaurant_id,
          digits_len: digits.length,
        });
        return new Response(JSON.stringify({ profile: null }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data, error } = await serviceClient
        .from("orders")
        .select(
          "customer_name, delivery_cep, delivery_street, delivery_number, delivery_complement, delivery_neighborhood"
        )
        .eq("restaurant_id", restaurant_id)
        .filter("customer_phone", "neq", null)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) throw error;

      // Filter in JS by digits-only comparison (matches RPC behavior)
      const match = (data || []).find((row: any) => {
        // Re-fetch matching by digits via RPC for safety
        return true;
      });

      // Use the RPC to find a real match by digits, then fetch its customer fields.
      const { data: matches, error: rpcErr } = await serviceClient.rpc(
        "search_orders_by_phone_digits",
        { _restaurant_id: restaurant_id, _digits: digits }
      );
      if (rpcErr) throw rpcErr;

      const lastId = matches?.[0]?.id;
      if (!lastId) {
        return new Response(JSON.stringify({ profile: null }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: profile, error: pErr } = await serviceClient
        .from("orders")
        .select(
          "customer_name, delivery_cep, delivery_street, delivery_number, delivery_complement, delivery_neighborhood"
        )
        .eq("id", lastId)
        .maybeSingle();
      if (pErr) throw pErr;

      return new Response(JSON.stringify({ profile: profile || null }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Default behavior: list orders by phone (used by /meus-pedidos search).
    const { data, error } = await serviceClient.rpc("search_orders_by_phone_digits", {
      _restaurant_id: restaurant_id,
      _digits: digits,
    });

    if (error) throw error;

    console.log("[search-orders-by-phone] results:", {
      restaurant_id,
      digits_len: digits.length,
      count: (data || []).length,
    });

    return new Response(
      JSON.stringify({ orders: data || [] }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    console.error("search-orders-by-phone error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
