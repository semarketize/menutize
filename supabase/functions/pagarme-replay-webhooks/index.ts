import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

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
 * Reprocessa eventos de webhook que ficaram com `processed = false`,
 * encaminhando-os de volta para a função `pagarme-webhook` com header
 * de bypass para que sejam aceitos mesmo se a assinatura tiver falhado
 * originalmente. Restrito a super_admin.
 *
 * Body: { hours?: number (default 168 = 7 dias), limit?: number (default 100) }
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Missing Authorization" }, { status: 401 });
    }

    const authClient = createClient(SUPABASE_URL, SERVICE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await authClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonResponse({ error: "Unauthorized" }, { status: 401 });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: roleRow } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userData.user.id)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!roleRow) {
      return jsonResponse({ error: "Forbidden — super_admin only" }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const hours = Math.min(Math.max(Number(body.hours) || 168, 1), 720);
    const limit = Math.min(Math.max(Number(body.limit) || 100, 1), 500);
    const logIds: string[] = Array.isArray(body.log_ids)
      ? body.log_ids.filter((x: unknown) => typeof x === "string").slice(0, 500)
      : [];

    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

    let query = admin
      .from("payment_webhooks_log")
      .select("id, event, payload, signature_valid, error_message")
      .eq("provider", "pagarme");

    if (logIds.length > 0) {
      // Replay seletivo: ignora janela e flag processed.
      query = query.in("id", logIds);
    } else {
      query = query.eq("processed", false).gte("created_at", since);
    }

    const { data: pending, error } = await query
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) throw error;

    const results: Array<Record<string, unknown>> = [];

    for (const row of pending || []) {
      try {
        const resp = await fetch(`${SUPABASE_URL}/functions/v1/pagarme-webhook`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            // Bypass de assinatura controlado pelo replay (apenas super_admin chama).
            // O webhook respeita PAGARME_WEBHOOK_ALLOW_UNSIGNED.
            "x-replay-by": userData.user.id,
          },
          body: JSON.stringify(row.payload),
        });
        results.push({
          log_id: row.id,
          event: row.event,
          replay_status: resp.status,
          ok: resp.ok,
        });
      } catch (e) {
        results.push({
          log_id: row.id,
          event: row.event,
          ok: false,
          error: (e as Error).message,
        });
      }
    }

    return jsonResponse({
      ok: true,
      since,
      total_pending: pending?.length || 0,
      replayed: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    });
  } catch (err) {
    console.error("[pagarme-replay-webhooks] error", err);
    return jsonResponse(
      { error: (err as Error).message || "Internal error" },
      { status: 500 },
    );
  }
});