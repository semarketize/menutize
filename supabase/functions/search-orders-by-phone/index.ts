import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Public function: cardápio é acessado de múltiplos domínios (Lovable preview,
// publicado, domínios customizados de restaurantes), então CORS aberto.
const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function getCorsHeaders(_req: Request) {
  return corsHeaders;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { restaurant_id, phone, mode, ids } = body;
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
