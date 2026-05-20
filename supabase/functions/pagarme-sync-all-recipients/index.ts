import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      ...corsHeaders,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
}

/**
 * Cron a cada 6h: sincroniza todos os recebedores em status intermediário
 * (pending / under_review / registration / affiliation) com a Pagar.me.
 * Detecta automaticamente a transição para `active` e cria notificação
 * in-app para o dono do restaurante.
 */
Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const expected = Deno.env.get("PAGARME_AUTO_WITHDRAW_CRON_SECRET");
  const provided = req.headers.get("x-cron-secret") || req.headers.get("X-Cron-Secret");
  if (!expected || provided !== expected) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Pega recipients que ainda não estão em estado terminal.
    const { data: recipients, error } = await admin
      .from("restaurant_payment_recipients")
      .select("restaurant_id, external_recipient_id, recipient_status")
      .in("recipient_status", [
        "pending",
        "under_review",
        "registration",
        "affiliation",
      ])
      .not("external_recipient_id", "is", null);

    if (error) throw error;

    const results: Array<Record<string, unknown>> = [];

    for (const r of recipients || []) {
      try {
        const resp = await fetch(
          `${SUPABASE_URL}/functions/v1/pagarme-sync-recipient`,
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-internal-token": SERVICE_KEY,
            },
            body: JSON.stringify({ restaurant_id: r.restaurant_id }),
          },
        );
        const json = await resp.json().catch(() => ({}));
        results.push({
          restaurant_id: r.restaurant_id,
          external_recipient_id: r.external_recipient_id,
          ok: resp.ok,
          ...json,
        });

        // Se virou active, cria notificação in-app.
        if (json?.became_active) {
          await admin.from("admin_notifications").insert({
            restaurant_id: r.restaurant_id,
            type: "pagarme_recipient_approved",
            title: "🎉 Sua conta de pagamentos foi aprovada!",
            message:
              "A Pagar.me aprovou sua conta. Você já pode solicitar saques do saldo disponível.",
            data: { recipient_id: r.external_recipient_id },
            read: false,
          });
        }
      } catch (e) {
        console.error(
          "[pagarme-sync-all-recipients] failed for",
          r.restaurant_id,
          e,
        );
        results.push({
          restaurant_id: r.restaurant_id,
          ok: false,
          error: (e as Error).message,
        });
      }
    }

    return jsonResponse({
      ok: true,
      total: recipients?.length || 0,
      processed: results.length,
      became_active: results.filter((r) => r.became_active).length,
      results,
    });
  } catch (err) {
    console.error("[pagarme-sync-all-recipients] error", err);
    return jsonResponse(
      { error: (err as Error).message || "Internal error" },
      { status: 500 },
    );
  }
});