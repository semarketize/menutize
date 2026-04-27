import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

/**
 * Worker da fila de WhatsApp.
 *
 * Disparado por pg_cron a cada 1 min. Para cada restaurante:
 *   - Respeita pausa de emergência (whatsapp_queue_paused).
 *   - Respeita janela horária (default 09:00-20:00 do horário local do servidor).
 *   - Respeita limite diário (default 80 msg/dia em campanhas+automações).
 *   - Respeita intervalo mínimo entre mensagens (default 12s, com jitter ±30%).
 *   - Pula opt-outs e clientes sem relacionamento (sem nenhum pedido prévio).
 *
 * NÃO é endpoint público para o app. Exige header X-Cron-Secret.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const DEFAULT_COUNTRY_CODE = "55";
const MAX_PER_RUN_PER_RESTAURANT = 5; // Quanto cada restaurante envia por execução do cron (1 min)
const MAX_RESTAURANTS_PER_RUN = 30;

function normalizePhone(input: string) {
  const digits = String(input || "").replace(/\D/g, "");
  return digits.startsWith(DEFAULT_COUNTRY_CODE) ? digits : `${DEFAULT_COUNTRY_CODE}${digits}`;
}

function jitter(baseSeconds: number) {
  const factor = 0.7 + Math.random() * 0.6; // 0.7..1.3
  return Math.round(baseSeconds * factor);
}

function nowInWindow(start: number, end: number) {
  const h = new Date().getHours();
  if (start <= end) return h >= start && h < end;
  // Janela atravessa meia-noite
  return h >= start || h < end;
}

function nextWindowStart(start: number) {
  const d = new Date();
  d.setMinutes(0, 0, 0);
  if (d.getHours() < start) {
    d.setHours(start);
  } else {
    d.setDate(d.getDate() + 1);
    d.setHours(start);
  }
  return d.toISOString();
}

async function sendViaZApi(integration: any, body: { to_phone: string; message?: string; image_url?: string | null; caption?: string | null }) {
  const baseUrl = `https://api.z-api.io/instances/${integration.provider_instance_id}/token/${integration.provider_token}`;
  const headers = {
    "Content-Type": "application/json",
    "Client-Token": integration.provider_client_token,
  };
  const phone = normalizePhone(body.to_phone);
  const isImage = !!body.image_url;
  const endpoint = isImage ? "send-image" : "send-text";
  const payload = isImage
    ? { phone, image: body.image_url, caption: body.caption ?? undefined }
    : { phone, message: body.message || "" };

  const response = await fetch(`${baseUrl}/${endpoint}`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const json = await response.json().catch(() => ({}));
  return { ok: response.ok, json, phone };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // Auth: header secreto compartilhado com pg_cron.
  const expected = Deno.env.get("WHATSAPP_QUEUE_CRON_SECRET");
  const provided = req.headers.get("x-cron-secret");
  if (!expected || provided !== expected) {
    return new Response(JSON.stringify({ error: "unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey);

  const stats = { processed: 0, sent: 0, skipped: 0, failed: 0, restaurants: 0 };

  // Pega itens "due" agrupados por restaurante.
  const nowIso = new Date().toISOString();
  const { data: dueItems, error: dueErr } = await admin
    .from("whatsapp_send_queue")
    .select("*")
    .eq("status", "queued")
    .lte("scheduled_for", nowIso)
    .order("scheduled_for", { ascending: true })
    .limit(MAX_RESTAURANTS_PER_RUN * MAX_PER_RUN_PER_RESTAURANT * 2);

  if (dueErr) {
    console.error("[wa-queue] fetch due error:", dueErr.message);
    return new Response(JSON.stringify({ error: "fetch_failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!dueItems || dueItems.length === 0) {
    return new Response(JSON.stringify({ ok: true, ...stats }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Agrupa por restaurante
  const byRestaurant = new Map<string, any[]>();
  for (const it of dueItems) {
    const list = byRestaurant.get(it.restaurant_id) ?? [];
    list.push(it);
    byRestaurant.set(it.restaurant_id, list);
  }

  for (const [restaurantId, items] of byRestaurant.entries()) {
    if (stats.restaurants >= MAX_RESTAURANTS_PER_RUN) break;
    stats.restaurants++;

    // Set de IDs de campanhas tocadas nesta rodada por este restaurante.
    // Usado no fim para emitir notificação quando uma campanha conclui.
    const touchedCampaignIds = new Set<string>();

    // Carrega restaurante e integração (1 query cada)
    const [{ data: restaurant }, { data: integration }, { data: optouts }] = await Promise.all([
      admin
        .from("restaurants")
        .select(
          "id, whatsapp_daily_limit, whatsapp_send_window_start, whatsapp_send_window_end, whatsapp_min_interval_seconds, whatsapp_queue_paused",
        )
        .eq("id", restaurantId)
        .maybeSingle(),
      admin.from("whatsapp_integrations").select("*").eq("restaurant_id", restaurantId).maybeSingle(),
      admin.from("whatsapp_opt_outs").select("customer_phone").eq("restaurant_id", restaurantId),
    ]);

    if (!restaurant) continue;

    if (restaurant.whatsapp_queue_paused) {
      // Adia 5 min para tentar de novo
      const reschedule = new Date(Date.now() + 5 * 60_000).toISOString();
      await admin
        .from("whatsapp_send_queue")
        .update({ scheduled_for: reschedule })
        .in("id", items.map((i) => i.id));
      continue;
    }

    const start = Number(restaurant.whatsapp_send_window_start ?? 9);
    const end = Number(restaurant.whatsapp_send_window_end ?? 20);
    if (!nowInWindow(start, end)) {
      const next = nextWindowStart(start);
      await admin
        .from("whatsapp_send_queue")
        .update({ scheduled_for: next })
        .in("id", items.map((i) => i.id));
      continue;
    }

    if (!integration || integration.provider !== "zapi" || !integration.provider_instance_id) {
      // Integração não pronta — adia 10 min, sem queimar tentativa
      const reschedule = new Date(Date.now() + 10 * 60_000).toISOString();
      await admin
        .from("whatsapp_send_queue")
        .update({ scheduled_for: reschedule, last_error: "integration_not_ready" })
        .in("id", items.map((i) => i.id));
      continue;
    }

    // Conta envios já feitos hoje (campanha + automação)
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const { count: sentToday = 0 } = await admin
      .from("whatsapp_send_queue")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .eq("status", "sent")
      .gte("sent_at", startOfDay.toISOString());

    let remainingToday = Math.max(0, (restaurant.whatsapp_daily_limit ?? 80) - (sentToday ?? 0));
    if (remainingToday === 0) {
      // Adia para o início da próxima janela (próximo dia)
      const next = nextWindowStart(start);
      await admin
        .from("whatsapp_send_queue")
        .update({ status: "skipped_daily_limit", last_error: "daily_limit_reached", scheduled_for: next })
        .in("id", items.slice(0, 1).map((i) => i.id));
      // Os demais ficam queued e serão reprocessados; só marcamos um para sinalizar.
      continue;
    }

    const optoutSet = new Set((optouts ?? []).map((o) => normalizePhone(o.customer_phone)));
    const minInterval = Number(restaurant.whatsapp_min_interval_seconds ?? 12);

    let processedThisRestaurant = 0;
    for (const item of items) {
      if (processedThisRestaurant >= MAX_PER_RUN_PER_RESTAURANT) break;
      if (remainingToday <= 0) break;

      stats.processed++;
      const phone = normalizePhone(item.to_phone);

      // Marca como "sending" (lock leve — se outra execução pegar, pula)
      const { data: locked, error: lockErr } = await admin
        .from("whatsapp_send_queue")
        .update({ status: "sending", attempts: (item.attempts ?? 0) + 1 })
        .eq("id", item.id)
        .eq("status", "queued")
        .select("id")
        .maybeSingle();
      if (lockErr || !locked) continue;

      // Opt-out check
      if (optoutSet.has(phone)) {
        await admin
          .from("whatsapp_send_queue")
          .update({ status: "skipped_optout", last_error: "customer_opted_out" })
          .eq("id", item.id);
        stats.skipped++;
        continue;
      }

      // Relacionamento: precisa ter pelo menos 1 pedido com esse telefone
      const { count: orderCount } = await admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId)
        .eq("customer_phone", phone);

      if (!orderCount || orderCount === 0) {
        await admin
          .from("whatsapp_send_queue")
          .update({ status: "skipped_no_relationship", last_error: "no_prior_order" })
          .eq("id", item.id);
        stats.skipped++;
        continue;
      }

      // Envia
      try {
        const { ok, json } = await sendViaZApi(integration, {
          to_phone: phone,
          message: item.message,
          image_url: item.image_url,
          caption: item.caption,
        });

        if (!ok) {
          await admin
            .from("whatsapp_send_queue")
            .update({
              status: (item.attempts ?? 0) + 1 >= 3 ? "failed" : "queued",
              last_error: json?.error ?? json?.message ?? JSON.stringify(json).slice(0, 500),
              scheduled_for: new Date(Date.now() + 5 * 60_000).toISOString(),
            })
            .eq("id", item.id);
          stats.failed++;
          continue;
        }

        const nowSent = new Date().toISOString();
        const providerMessageId = json?.messageId || json?.zaapId || json?.id || null;

        await admin
          .from("whatsapp_send_queue")
          .update({ status: "sent", sent_at: nowSent, last_error: null })
          .eq("id", item.id);

        // Loga em customer_messages para aparecer no histórico/inbox
        await admin.from("customer_messages").insert({
          restaurant_id: restaurantId,
          customer_phone: phone,
          customer_name: item.customer_name,
          direction: "outbound",
          message_text: item.image_url ? (item.caption || item.message || "Imagem enviada") : (item.message || ""),
          message_type: item.message_type,
          source_id: item.source_id ?? null,
          status: "sent",
          media_url: item.image_url ?? null,
          media_type: item.image_url ? "image" : null,
        });

        await admin.from("whatsapp_messages_log").insert({
          restaurant_id: restaurantId,
          to_phone: phone,
          payload: {
            queued_id: item.id,
            message_type: item.message_type,
            source_id: item.source_id,
          },
          status: "sent",
          provider_status: "sent",
          provider_message_id: providerMessageId,
          direction: "outbound",
          message_type: item.image_url ? "image" : item.message_type,
          media_url: item.image_url,
          caption: item.caption,
          raw_response: json,
          sent_at: nowSent,
        });

        stats.sent++;
        remainingToday--;
        processedThisRestaurant++;

        if (item.message_type === "campaign" && item.source_id) {
          touchedCampaignIds.add(item.source_id);
        }

        // Espera com jitter antes do próximo envio do mesmo restaurante
        if (processedThisRestaurant < MAX_PER_RUN_PER_RESTAURANT && remainingToday > 0) {
          const wait = jitter(minInterval) * 1000;
          await new Promise((r) => setTimeout(r, wait));
        }
      } catch (e) {
        console.error("[wa-queue] send error:", (e as Error).message);
        await admin
          .from("whatsapp_send_queue")
          .update({
            status: (item.attempts ?? 0) + 1 >= 3 ? "failed" : "queued",
            last_error: String((e as Error).message).slice(0, 500),
            scheduled_for: new Date(Date.now() + 5 * 60_000).toISOString(),
          })
          .eq("id", item.id);
        stats.failed++;
      }
    }

    // Para cada campanha tocada, verifica se ainda há mensagens pendentes.
    // Se não houver, emite uma notificação no painel do dono.
    for (const campaignId of touchedCampaignIds) {
      try {
        const { count: pending } = await admin
          .from("whatsapp_send_queue")
          .select("id", { count: "exact", head: true })
          .eq("source_id", campaignId)
          .in("status", ["queued", "sending"]);

        if ((pending ?? 0) > 0) continue;

        // Já emitiu notificação para essa campanha? Evita duplicata.
        const { data: existingNotif } = await admin
          .from("admin_notifications")
          .select("id")
          .eq("restaurant_id", restaurantId)
          .eq("type", "campaign_completed")
          .contains("data", { campaign_id: campaignId })
          .limit(1)
          .maybeSingle();
        if (existingNotif) continue;

        // Conta totais finais
        const base = () =>
          admin
            .from("whatsapp_send_queue")
            .select("id", { count: "exact", head: true })
            .eq("source_id", campaignId);
        const [{ count: total }, { count: sent }, { count: failed }] = await Promise.all([
          base(),
          base().eq("status", "sent"),
          base().eq("status", "failed"),
        ]);

        const { data: campaign } = await admin
          .from("customer_campaigns")
          .select("name")
          .eq("id", campaignId)
          .maybeSingle();

        await admin.from("admin_notifications").insert({
          restaurant_id: restaurantId,
          type: "campaign_completed",
          title: `Campanha "${campaign?.name ?? "(sem nome)"}" concluída`,
          message: `${sent ?? 0} de ${total ?? 0} mensagens enviadas${(failed ?? 0) > 0 ? ` • ${failed} falharam` : ""}.`,
          data: { campaign_id: campaignId, total, sent, failed },
        });
      } catch (e) {
        console.error("[wa-queue] notify completion error:", (e as Error).message);
      }
    }
  }

  return new Response(JSON.stringify({ ok: true, ...stats }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});