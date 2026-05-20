import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";
import { z } from "npm:zod@3.23.8";

const BodySchema = z.object({
  restaurant_id: z.string().uuid(),
  code: z.string().min(1).max(64),
}).strict();

// Rate-limit em memória por IP (best-effort; isolada por instância da função).
const RATE_WINDOW_MS = 5 * 60 * 1000; // 5 min
const RATE_MAX = 10;                  // 10 tentativas / 5 min / IP
const attemptsByIp = new Map<string, number[]>();

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "unknown";
}

function tooManyAttempts(ip: string): boolean {
  const now = Date.now();
  const arr = (attemptsByIp.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (arr.length >= RATE_MAX) {
    attemptsByIp.set(ip, arr);
    return true;
  }
  arr.push(now);
  attemptsByIp.set(ip, arr);
  return false;
}

function constantTimeEquals(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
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

    const ip = clientIp(req);
    if (tooManyAttempts(ip)) {
      return new Response(
        JSON.stringify({ valid: false, error: "rate_limited" }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return new Response(
        JSON.stringify({ valid: false, error: "invalid_payload", details: parsed.error.flatten() }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const { restaurant_id, code } = parsed.data;

    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: restaurant, error } = await serviceClient
      .from("restaurants")
      .select("waiter_access_code, waiter_access_enabled")
      .eq("id", restaurant_id)
      .single();

    if (error || !restaurant) {
      return new Response(
        JSON.stringify({ valid: false, error: "Restaurant not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!restaurant.waiter_access_enabled) {
      return new Response(
        JSON.stringify({ valid: false, error: "Waiter access is disabled" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const stored = String(restaurant.waiter_access_code ?? "");
    const valid = stored.length > 0 && constantTimeEquals(stored, code);

    return new Response(
      JSON.stringify({ valid }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ valid: false, error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
