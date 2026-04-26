import { supabase } from "@/integrations/supabase/client";

export type EnqueueRow = {
  restaurant_id: string;
  to_phone: string;
  customer_name?: string | null;
  message?: string | null;
  image_url?: string | null;
  caption?: string | null;
  message_type: "campaign" | "automation";
  source_id?: string | null;
  scheduled_for?: string;
};

/**
 * Enfileira mensagens em massa para envio assíncrono pelo worker
 * `whatsapp-process-queue`. Retorna a quantidade efetivamente enfileirada
 * (após filtrar opt-outs e clientes sem relacionamento).
 *
 * O servidor (worker) ainda revalida tudo, mas pré-filtramos aqui pra UX.
 */
export async function enqueueWhatsAppMessages(rows: EnqueueRow[]) {
  if (rows.length === 0) return { enqueued: 0, skipped_optout: 0, skipped_no_relationship: 0 };

  const restaurantId = rows[0].restaurant_id;
  const phones = Array.from(new Set(rows.map((r) => normalize(r.to_phone))));

  // 1) Filtra opt-outs
  const { data: optouts } = await supabase
    .from("whatsapp_opt_outs" as any)
    .select("customer_phone")
    .eq("restaurant_id", restaurantId)
    .in("customer_phone", phones);
  const optoutSet = new Set((optouts ?? []).map((o: any) => normalize(o.customer_phone)));

  // 2) Filtra phones sem nenhum pedido
  const { data: orderRows } = await supabase
    .from("orders")
    .select("customer_phone")
    .eq("restaurant_id", restaurantId)
    .in("customer_phone", phones);
  const withRelationship = new Set((orderRows ?? []).map((o: any) => normalize(o.customer_phone)));

  let skippedOptout = 0;
  let skippedNoRel = 0;
  const toInsert = rows.filter((r) => {
    const p = normalize(r.to_phone);
    if (optoutSet.has(p)) {
      skippedOptout++;
      return false;
    }
    if (!withRelationship.has(p)) {
      skippedNoRel++;
      return false;
    }
    return true;
  });

  if (toInsert.length === 0) {
    return { enqueued: 0, skipped_optout: skippedOptout, skipped_no_relationship: skippedNoRel };
  }

  const payload = toInsert.map((r) => ({
    restaurant_id: r.restaurant_id,
    to_phone: normalize(r.to_phone),
    customer_name: r.customer_name ?? null,
    message: r.message ?? null,
    image_url: r.image_url ?? null,
    caption: r.caption ?? null,
    message_type: r.message_type,
    source_id: r.source_id ?? null,
    scheduled_for: r.scheduled_for ?? new Date().toISOString(),
    status: "queued",
  }));

  const { error } = await supabase.from("whatsapp_send_queue" as any).insert(payload);
  if (error) throw error;

  return {
    enqueued: toInsert.length,
    skipped_optout: skippedOptout,
    skipped_no_relationship: skippedNoRel,
  };
}

function normalize(phone: string) {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.startsWith("55") ? digits : `55${digits}`;
}