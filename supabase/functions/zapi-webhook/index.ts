import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getWebhookCorsHeaders, webhookCorsPreflight } from "../_shared/cors.ts";

const DEFAULT_COUNTRY_CODE = "55";

function normalizePhone(input: string | null | undefined) {
  const digits = String(input || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.startsWith(DEFAULT_COUNTRY_CODE) ? digits : `${DEFAULT_COUNTRY_CODE}${digits}`;
}

function pickFirst<T = string>(...vals: any[]): T | null {
  for (const v of vals) {
    if (v !== undefined && v !== null && v !== "") return v as T;
  }
  return null;
}

function extractInbound(payload: any) {
  // Z-API ReceivedCallback: { type: "ReceivedCallback", phone, fromMe, senderName, text: { message }, image, audio, document, ... }
  const phone = pickFirst<string>(payload?.phone, payload?.from, payload?.sender, payload?.contact?.phone);
  const senderName = pickFirst<string>(
    payload?.senderName,
    payload?.chatName,
    payload?.notifyName,
    payload?.contact?.name,
    payload?.pushName,
  );

  let text: string | null = null;
  let messageType = "whatsapp";

  if (payload?.text?.message) {
    text = String(payload.text.message);
  } else if (typeof payload?.text === "string") {
    text = payload.text;
  } else if (payload?.image) {
    text = payload.image.caption ? `[Imagem] ${payload.image.caption}` : "[Imagem recebida]";
    messageType = "whatsapp";
  } else if (payload?.audio) {
    text = "[Áudio recebido]";
  } else if (payload?.video) {
    text = payload.video.caption ? `[Vídeo] ${payload.video.caption}` : "[Vídeo recebido]";
  } else if (payload?.document) {
    text = `[Documento] ${payload.document.fileName || ""}`.trim();
  } else if (payload?.location) {
    text = "[Localização recebida]";
  } else if (payload?.contact) {
    text = `[Contato] ${payload.contact?.displayName || ""}`.trim();
  } else if (payload?.sticker) {
    text = "[Figurinha]";
  }

  return { phone, senderName, text, messageType };
}

function extractStatus(payload: any) {
  // Z-API MessageStatusCallback: { ids: [...], status: "SENT"|"RECEIVED"|"READ"|"PLAYED"|"DELIVERED"|"READ-SELF"|"FAILED"|... , messageId, ... }
  const status = pickFirst<string>(payload?.status, payload?.messageStatus, payload?.value);
  const ids: string[] = [];
  if (payload?.messageId) ids.push(String(payload.messageId));
  if (payload?.ids && Array.isArray(payload.ids)) {
    for (const id of payload.ids) ids.push(String(id));
  }
  if (payload?.zaapId) ids.push(String(payload.zaapId));
  if (payload?.id) ids.push(String(payload.id));

  return { status: status ? String(status).toUpperCase() : null, ids: Array.from(new Set(ids)) };
}

async function findIntegrationByInstance(admin: any, instanceId: string | null) {
  if (!instanceId) return null;
  const { data } = await admin
    .from("whatsapp_integrations")
    .select("restaurant_id, provider_instance_id, provider_client_token")
    .eq("provider_instance_id", instanceId)
    .eq("provider", "zapi")
    .maybeSingle();
  return data;
}

Deno.serve(async (req) => {
  const corsHeaders = getWebhookCorsHeaders();
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey);

    let payload: any = null;
    try {
      payload = await req.json();
    } catch {
      return new Response("invalid json", { status: 400, headers: corsHeaders });
    }

    // Z-API entrega instanceId no payload (pode estar em vários campos dependendo do evento)
    const instanceId = pickFirst<string>(
      payload?.instanceId,
      payload?.instance_id,
      payload?.instance?.id,
      payload?.data?.instanceId,
    );

    const integration = await findIntegrationByInstance(admin, instanceId);
    if (!integration) {
      // Não tem como amarrar a um restaurante — responde 200 para a Z-API não retentar para sempre,
      // mas registra para diagnóstico via console.
      console.warn("[zapi-webhook] integration_not_found", { instanceId, type: payload?.type });
      return new Response("ok", { status: 200, headers: corsHeaders });
    }

    // Validação: header Client-Token deve bater com o configurado para a instância.
    // Se a integração tiver token configurado, exige o header — não pode ser omitido.
    const headerToken = req.headers.get("client-token") || req.headers.get("Client-Token");
    // Fail closed: an integration without a configured client_token cannot be
    // authenticated, so refuse webhook events instead of accepting forged ones.
    if (!integration.provider_client_token) {
      console.error("[zapi-webhook] integration_missing_client_token", {
        instanceId,
        restaurantId: integration.restaurant_id,
      });
      return new Response("forbidden", { status: 403, headers: corsHeaders });
    }
    if (!headerToken || headerToken !== integration.provider_client_token) {
      console.warn("[zapi-webhook] invalid_or_missing_client_token", {
        instanceId,
        restaurantId: integration.restaurant_id,
        hadHeader: Boolean(headerToken),
      });
      return new Response("forbidden", { status: 403, headers: corsHeaders });
    }

    const restaurantId = integration.restaurant_id;
    const eventType = String(payload?.type || payload?.event || "unknown");

    // ============= MENSAGEM RECEBIDA =============
    if (eventType === "ReceivedCallback" || eventType === "OnReceiveCallback" || (payload?.phone && payload?.fromMe === false)) {
      if (payload?.fromMe === true) {
        // Mensagem que o próprio número enviou (pelo celular físico) — registra como outbound informativo
        await admin.from("whatsapp_webhook_events").insert({
          restaurant_id: restaurantId,
          provider: "zapi",
          event_type: eventType,
          direction: "outbound",
          event_status: "from_device",
          customer_phone: normalizePhone(payload?.phone) || null,
          payload,
          payload_summary: extractInbound(payload).text,
          source_instance_id: instanceId,
        });
        return new Response("ok", { status: 200, headers: corsHeaders });
      }

      const { phone, senderName, text, messageType } = extractInbound(payload);
      const normalized = normalizePhone(phone);

      if (!normalized) {
        return new Response("ok", { status: 200, headers: corsHeaders });
      }

      await admin.from("whatsapp_webhook_events").insert({
        restaurant_id: restaurantId,
        provider: "zapi",
        event_type: eventType,
        direction: "inbound",
        event_status: "received",
        customer_phone: normalized,
        payload,
        payload_summary: text,
        source_instance_id: instanceId,
      });

      await admin.from("customer_messages").insert({
        restaurant_id: restaurantId,
        customer_phone: normalized,
        customer_name: senderName || null,
        direction: "inbound",
        message_type: messageType,
        message_text: text || "[Mensagem recebida]",
        status: "received",
      });

      // ============= OPT-OUT AUTOMÁTICO =============
      // Detecta palavras-chave de descadastro nas mensagens recebidas e marca o cliente
      // como opt-out para que campanhas e automações pulem esse número.
      const optoutKeywords = [
        "parar", "sair", "stop", "cancelar", "remover", "descadastrar",
        "nao quero", "não quero", "para de mandar", "pare de mandar",
      ];
      const lower = (text || "").toLowerCase().trim();
      const isOptout = optoutKeywords.some((kw) =>
        lower === kw || lower.startsWith(kw + " ") || lower.endsWith(" " + kw),
      );
      if (isOptout) {
        await admin.from("whatsapp_opt_outs").upsert(
          {
            restaurant_id: restaurantId,
            customer_phone: normalized,
            reason: "keyword_stop",
            notes: `via zapi_webhook: "${lower.slice(0, 180)}"`,
          },
          { onConflict: "restaurant_id,customer_phone" },
        );
        // Cancela mensagens ainda na fila para esse número
        await admin
          .from("whatsapp_send_queue")
          .update({ status: "skipped_optout", last_error: "customer_opted_out" })
          .eq("restaurant_id", restaurantId)
          .eq("to_phone", normalized)
          .eq("status", "queued");
      }

      return new Response("ok", { status: 200, headers: corsHeaders });
    }

    // ============= STATUS DE ENTREGA =============
    if (eventType === "MessageStatusCallback" || eventType === "DeliveryCallback" || payload?.status) {
      const { status, ids } = extractStatus(payload);
      const nowIso = new Date().toISOString();

      await admin.from("whatsapp_webhook_events").insert({
        restaurant_id: restaurantId,
        provider: "zapi",
        event_type: eventType,
        direction: "outbound",
        event_status: status,
        customer_phone: normalizePhone(payload?.phone) || null,
        payload,
        payload_summary: status,
        source_instance_id: instanceId,
      });

      if (status && ids.length > 0) {
        const fields: Record<string, any> = {
          provider_status: status,
        };
        if (status === "SENT") {
          fields.sent_at = nowIso;
          fields.status = "sent";
        }
        if (status === "RECEIVED" || status === "DELIVERED") {
          fields.delivered_at = nowIso;
          fields.status = "delivered";
        }
        if (status === "READ" || status === "PLAYED") {
          fields.read_at = nowIso;
          fields.status = "read";
        }
        if (status === "FAILED" || status === "ERROR") {
          fields.failed_at = nowIso;
          fields.status = "failed";
          fields.error_message = payload?.error || payload?.reason || "Falha reportada pela Z-API";
        }

        await admin
          .from("whatsapp_messages_log")
          .update(fields)
          .in("provider_message_id", ids)
          .eq("restaurant_id", restaurantId);

        // Reflete o status também em customer_messages que tenham source_id apontando para o log
        if (status === "READ" || status === "DELIVERED" || status === "FAILED") {
          const { data: logRows } = await admin
            .from("whatsapp_messages_log")
            .select("id")
            .in("provider_message_id", ids)
            .eq("restaurant_id", restaurantId);

          if (logRows && logRows.length > 0) {
            const logIds = logRows.map((r) => r.id);
            const cmStatus =
              status === "READ" ? "read" : status === "FAILED" ? "failed" : "delivered";
            await admin
              .from("customer_messages")
              .update({ status: cmStatus })
              .in("source_id", logIds);
          }
        }
      }

      return new Response("ok", { status: 200, headers: corsHeaders });
    }

    // ============= OUTROS EVENTOS (presence, connection, etc.) =============
    await admin.from("whatsapp_webhook_events").insert({
      restaurant_id: restaurantId,
      provider: "zapi",
      event_type: eventType,
      direction: null,
      event_status: payload?.status ? String(payload.status) : null,
      customer_phone: normalizePhone(payload?.phone) || null,
      payload,
      payload_summary: payload?.message || null,
      source_instance_id: instanceId,
    });

    return new Response("ok", { status: 200, headers: corsHeaders });
  } catch (e) {
    console.error("[zapi-webhook] internal", e);
    return new Response("error", { status: 500, headers: corsHeaders });
  }
});