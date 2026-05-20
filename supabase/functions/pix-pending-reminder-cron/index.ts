/**
 * pix-pending-reminder-cron
 * ----------------------------------------------------------------------------
 * Roda a cada 5 min via pg_cron. Para cada pedido com:
 *   - payment_status = 'awaiting_payment'
 *   - payment_qr_code IS NOT NULL (PIX gerado)
 *   - payment_expires_at > now() (ainda válido)
 *   - created_at <= now() - X minutos (X = trigger_config.minutes da automação)
 *
 * envia 2 mensagens WhatsApp (intro + código copia-e-cola), respeitando:
 *   - automação `pix_pending_reminder` ativa para o restaurante
 *   - idempotência por order_id (uma vez só por pedido)
 */

// deno-lint-ignore-file no-explicit-any
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders } from "../_shared/cors.ts";
import {
  sendWhatsAppInternal,
  buildPixPendingReminderIntro,
} from "../_shared/whatsapp-internal.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const DEFAULT_MIN_MINUTES = 5;
const MAX_MINUTES_AGE = 60 * 24; // não tentar reenviar para PIX criados há mais de 24h

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  // Cron-secret obrigatório: bloqueia disparos não autorizados.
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
    // 1) Carrega automações ativas do tipo pix_pending_reminder, agrupadas por restaurante.
    const { data: automations, error: autoErr } = await supabase
      .from("campaign_automations")
      .select("restaurant_id, trigger_config, message_template, image_url")
      .eq("trigger_type", "pix_pending_reminder")
      .eq("is_active", true);
    if (autoErr) throw autoErr;

    const byRestaurant = new Map<string, { minutes: number; template: string | null; imageUrl: string | null }>();
    for (const a of automations || []) {
      const cfg = (a.trigger_config as any) || {};
      const min = Math.max(1, parseInt(cfg.minutes ?? DEFAULT_MIN_MINUTES, 10) || DEFAULT_MIN_MINUTES);
      byRestaurant.set(a.restaurant_id, {
        minutes: min,
        template: a.message_template ?? null,
        imageUrl: (a as any).image_url ?? null,
      });
    }

    if (byRestaurant.size === 0) {
      return new Response(
        JSON.stringify({ ok: true, reason: "no_active_automations", duration_ms: Date.now() - startedAt }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 2) Busca todos os pedidos pendentes de PIX para esses restaurantes.
    const restaurantIds = Array.from(byRestaurant.keys());
    const cutoffMax = new Date(Date.now() - MAX_MINUTES_AGE * 60 * 1000).toISOString();

    const { data: orders, error: ordErr } = await supabase
      .from("orders")
      .select("id, restaurant_id, order_number, customer_name, customer_phone, total_amount, payment_qr_code, payment_expires_at, created_at")
      .in("restaurant_id", restaurantIds)
      .eq("payment_status", "awaiting_payment")
      .not("payment_qr_code", "is", null)
      .not("customer_phone", "is", null)
      .gt("payment_expires_at", new Date().toISOString())
      .gte("created_at", cutoffMax)
      .limit(200);
    if (ordErr) throw ordErr;

    stats.scanned = orders?.length || 0;
    if (!orders || orders.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, ...stats, duration_ms: Date.now() - startedAt }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // 3) Carrega nomes dos restaurantes (para usar na mensagem).
    const { data: restaurants } = await supabase
      .from("restaurants")
      .select("id, name")
      .in("id", restaurantIds);
    const restMap = new Map<string, string | null>(
      (restaurants || []).map((r) => [r.id as string, (r.name as string | null) ?? null]),
    );

    const now = Date.now();

    for (const order of orders) {
      const cfg = byRestaurant.get(order.restaurant_id);
      if (!cfg) {
        stats.skipped++;
        continue;
      }

      const ageMin = (now - new Date(order.created_at).getTime()) / 60000;
      if (ageMin < cfg.minutes) {
        stats.skipped++;
        continue;
      }

      try {
        // Mensagem 1/2 — texto explicativo
        const intro = buildPixPendingReminderIntro({
          customerName: order.customer_name,
          orderNumber: order.order_number,
          totalAmount: Number(order.total_amount || 0),
          expiresAt: order.payment_expires_at,
          restaurantName: restMap.get(order.restaurant_id) ?? null,
        });

        const r1 = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone!,
          customer_name: order.customer_name,
          message: intro,
          message_type: "pix_pending_reminder_intro",
          order_id: order.id,
          image_url: cfg.imageUrl,
          idempotency_key: `pix_pending_reminder_intro:${order.id}`,
        });

        // Se idempotência detectou duplicata, não envia o código também.
        if (r1.reason === "duplicate") {
          stats.skipped++;
          continue;
        }

        if (!r1.ok) {
          stats.failed++;
          continue;
        }

        await new Promise((res) => setTimeout(res, 700));

        // Mensagem 2/2 — código PIX puro
        const r2 = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone!,
          customer_name: order.customer_name,
          message: order.payment_qr_code!,
          message_type: "pix_pending_reminder_code",
          order_id: order.id,
          idempotency_key: `pix_pending_reminder_code:${order.id}`,
        });

        if (r2.ok) stats.sent++;
        else stats.failed++;
      } catch (e) {
        console.warn("[pix-pending-reminder-cron] erro no pedido", order.id, e);
        stats.failed++;
      }
    }

    return new Response(
      JSON.stringify({ ok: true, ...stats, duration_ms: Date.now() - startedAt }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error: any) {
    console.error("[pix-pending-reminder-cron] fatal", error);
    return new Response(
      JSON.stringify({ ok: false, error: error?.message || String(error), ...stats }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});