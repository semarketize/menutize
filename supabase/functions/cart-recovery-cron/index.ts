/**
 * cart-recovery-cron
 * ----------------------------------------------------------------------------
 * Roda a cada 10 min via pg_cron. Para cada carrinho abandonado (não recuperado)
 * com idade >= X minutos (X = trigger_config.minutes da automação payment_link_recovery),
 * envia 1 mensagem WhatsApp com link para o cliente continuar de onde parou.
 *
 * O link aponta para o cardápio público com `?recover=<abandoned_cart_id>` —
 * o cardápio detecta o param e pré-popula o carrinho.
 *
 * Idempotência: 1 envio por abandoned_cart_id (chave estável).
 */

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders } from "../_shared/cors.ts";
import {
  sendWhatsAppInternal,
  buildCartRecoveryMessage,
} from "../_shared/whatsapp-internal.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DEFAULT_PUBLIC_BASE_URL = "https://tasty-tables-now.lovable.app";

function normalizeBaseUrl(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return DEFAULT_PUBLIC_BASE_URL;
  return raw.replace(/\/+$/, "");
}

const DEFAULT_MIN_MINUTES = 30;
const MAX_AGE_HOURS = 24; // só envia para carrinhos com até 24h de vida

function buildItemsPreview(items: any): string {
  if (!Array.isArray(items)) return "";
  return items
    .slice(0, 4)
    .map((it: any) => {
      const qty = Number(it?.quantity || 1);
      const name = String(it?.name || "Item");
      return `• ${qty}x ${name}`;
    })
    .join("\n");
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const expected = Deno.env.get("WHATSAPP_QUEUE_CRON_SECRET");
  const provided = req.headers.get("x-cron-secret") || req.headers.get("X-Cron-Secret");
  if (!expected || provided !== expected) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const startedAt = Date.now();
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  const stats = { scanned: 0, sent: 0, skipped: 0, failed: 0 };

  try {
    // 1) Carrega automações ativas do tipo payment_link_recovery.
    const { data: automations, error: autoErr } = await supabase
      .from("campaign_automations")
      .select("restaurant_id, trigger_config, image_url")
      .eq("trigger_type", "payment_link_recovery")
      .eq("is_active", true);
    if (autoErr) throw autoErr;

    const byRestaurant = new Map<string, { minutes: number; imageUrl: string | null }>();
    for (const a of automations || []) {
      const cfg = (a.trigger_config as any) || {};
      const min = Math.max(5, parseInt(cfg.minutes ?? DEFAULT_MIN_MINUTES, 10) || DEFAULT_MIN_MINUTES);
      byRestaurant.set(a.restaurant_id, { minutes: min, imageUrl: (a as any).image_url ?? null });
    }

    if (byRestaurant.size === 0) {
      return new Response(
        JSON.stringify({ ok: true, reason: "no_active_automations", duration_ms: Date.now() - startedAt }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const restaurantIds = Array.from(byRestaurant.keys());
    const cutoffMax = new Date(Date.now() - MAX_AGE_HOURS * 60 * 60 * 1000).toISOString();

    // 2) Busca carrinhos abandonados elegíveis.
    const { data: carts, error: cartErr } = await supabase
      .from("abandoned_carts")
      .select("id, restaurant_id, customer_name, customer_phone, items, subtotal, created_at, recovered")
      .in("restaurant_id", restaurantIds)
      .eq("recovered", false)
      .gte("created_at", cutoffMax)
      .not("customer_phone", "is", null)
      .limit(200);
    if (cartErr) throw cartErr;

    stats.scanned = carts?.length || 0;
    if (!carts || carts.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, ...stats, duration_ms: Date.now() - startedAt }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 3) Carrega slugs/nomes dos restaurantes.
    const { data: restaurants } = await supabase
      .from("restaurants")
      .select("id, name, slug, public_base_url")
      .in("id", restaurantIds);
    const restMap = new Map<
      string,
      { name: string | null; slug: string | null; baseUrl: string }
    >(
      (restaurants || []).map((r) => [
        r.id as string,
        {
          name: (r.name as string | null) ?? null,
          slug: (r.slug as string | null) ?? null,
          baseUrl: normalizeBaseUrl(r.public_base_url as string | null),
        },
      ]),
    );

    const now = Date.now();

    for (const cart of carts) {
      const cfg = byRestaurant.get(cart.restaurant_id);
      if (!cfg) {
        stats.skipped++;
        continue;
      }

      const ageMin = (now - new Date(cart.created_at).getTime()) / 60000;
      if (ageMin < cfg.minutes) {
        stats.skipped++;
        continue;
      }

      const restInfo = restMap.get(cart.restaurant_id);
      if (!restInfo?.slug) {
        stats.skipped++;
        continue;
      }

      const recoveryLink = `${restInfo.baseUrl}/menu/${restInfo.slug}?recover=${cart.id}`;

      try {
        const message = buildCartRecoveryMessage({
          customerName: cart.customer_name,
          subtotal: Number(cart.subtotal || 0),
          itemsPreview: buildItemsPreview(cart.items),
          recoveryLink,
          restaurantName: restInfo.name,
        });

        const r = await sendWhatsAppInternal({
          restaurant_id: cart.restaurant_id,
          to_phone: cart.customer_phone!,
          customer_name: cart.customer_name,
          message,
          message_type: "cart_recovery_link",
          image_url: cfg.imageUrl,
          idempotency_key: `cart_recovery:${cart.id}`,
        });

        if (r.reason === "duplicate") stats.skipped++;
        else if (r.ok) stats.sent++;
        else stats.failed++;
      } catch (e) {
        console.warn("[cart-recovery-cron] erro no carrinho", cart.id, e);
        stats.failed++;
      }
    }

    return new Response(
      JSON.stringify({ ok: true, ...stats, duration_ms: Date.now() - startedAt }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error: any) {
    console.error("[cart-recovery-cron] fatal", error);
    return new Response(
      JSON.stringify({ ok: false, error: error?.message || String(error), ...stats }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});