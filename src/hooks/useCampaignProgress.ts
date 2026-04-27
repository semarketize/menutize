import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface CampaignProgress {
  total: number;
  sent: number;
  queued: number;
  sending: number;
  failed: number;
  cancelled: number;
  skipped: number;          // soma dos skipped_*
  skippedOptout: number;
  skippedNoRel: number;
  skippedDailyLimit: number;
  /** Mensagens entregues no aparelho (status delivered ou read em customer_messages) */
  delivered: number;
  /** Mensagens lidas pelo cliente (status read em customer_messages) */
  read: number;
  /** Telefones únicos que responderam após o início da campanha */
  replied: number;
  /** Início efetivo: primeira mensagem enviada (created_at em customer_messages) */
  startedAt: string | null;
  /** Última mensagem enviada — define o "fim" da janela já realizada */
  lastSentAt: string | null;
  /** Duração em dias entre primeira e última mensagem (mín. 1 quando há envios) */
  durationDays: number;
  /** Estimativa: dias úteis restantes para terminar com base no limite diário */
  etaDays: number;
  /** Data prevista de término (ISO date sem hora) */
  etaDate: string | null;
  /** Percentual concluído (sent + skipped + cancelled + failed) / total */
  pctDone: number;
}

/**
 * Agrega o progresso da fila por `source_id` (id da campanha).
 * Lê apenas `whatsapp_send_queue` filtrando pelo source — bem leve.
 * Atualiza a cada 20s pra dar sensação de "vivo" sem martelar o DB.
 */
export function useCampaignProgress(
  campaignId: string | null | undefined,
  dailyLimit: number = 150,
  restaurantId?: string | null,
) {
  return useQuery<CampaignProgress | null>({
    queryKey: ["campaign-progress", campaignId, restaurantId ?? null],
    enabled: !!campaignId,
    refetchInterval: 20_000,
    queryFn: async () => {
      if (!campaignId) return null;

      // Uma única query agregando por status seria ideal, mas a API JS não
      // suporta GROUP BY direto; fazemos N counts em paralelo (são pequenos).
      const base = () =>
        supabase
          .from("whatsapp_send_queue" as any)
          .select("id", { count: "exact", head: true })
          .eq("source_id", campaignId);

      const [
        { count: total },
        { count: sent },
        { count: queued },
        { count: sending },
        { count: failed },
        { count: cancelled },
        { count: skippedOptout },
        { count: skippedNoRel },
        { count: skippedDailyLimit },
      ] = await Promise.all([
        base(),
        base().eq("status", "sent"),
        base().eq("status", "queued"),
        base().eq("status", "sending"),
        base().eq("status", "failed"),
        base().eq("status", "cancelled"),
        base().eq("status", "skipped_optout"),
        base().eq("status", "skipped_no_relationship"),
        base().eq("status", "skipped_daily_limit"),
      ]);

      const t = total ?? 0;
      const s = sent ?? 0;
      const q = queued ?? 0;
      const snd = sending ?? 0;
      const f = failed ?? 0;
      const c = cancelled ?? 0;
      const so = skippedOptout ?? 0;
      const sn = skippedNoRel ?? 0;
      const sd = skippedDailyLimit ?? 0;
      const skipped = so + sn + sd;

      const remaining = q + snd;
      const safeLimit = Math.max(1, dailyLimit);
      const etaDays = remaining > 0 ? Math.ceil(remaining / safeLimit) : 0;

      let etaDate: string | null = null;
      if (etaDays > 0) {
        const d = new Date();
        d.setDate(d.getDate() + etaDays);
        etaDate = d.toISOString().slice(0, 10);
      }

      const done = s + skipped + c + f;
      const pctDone = t > 0 ? Math.min(100, Math.round((done / t) * 100)) : 0;

      // ----- Métricas de entrega/leitura/resposta -----
      // customer_messages guarda o status real do WhatsApp (sent/delivered/read).
      // Cruzamos pelo source_id (id da campanha) para isolar os envios dela.
      const msgBase = () =>
        supabase
          .from("customer_messages" as any)
          .select("id", { count: "exact", head: true })
          .eq("source_id", campaignId)
          .eq("direction", "outbound");

      const [
        { count: deliveredCount },
        { count: readCount },
        firstSentRes,
        lastSentRes,
      ] = await Promise.all([
        msgBase().in("status", ["delivered", "read"]),
        msgBase().eq("status", "read"),
        supabase
          .from("customer_messages" as any)
          .select("created_at")
          .eq("source_id", campaignId)
          .eq("direction", "outbound")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("customer_messages" as any)
          .select("created_at")
          .eq("source_id", campaignId)
          .eq("direction", "outbound")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const startedAt = (firstSentRes.data as any)?.created_at ?? null;
      const lastSentAt = (lastSentRes.data as any)?.created_at ?? null;

      // Respostas: telefones únicos que mandaram inbound depois do startedAt.
      // Como inbound não carrega source_id, restringimos por restaurante + janela
      // de tempo + lista de telefones que receberam essa campanha.
      let replied = 0;
      if (startedAt && restaurantId) {
        const recipients = await supabase
          .from("customer_messages" as any)
          .select("customer_phone")
          .eq("source_id", campaignId)
          .eq("direction", "outbound")
          .limit(5000);
        const phones = Array.from(
          new Set(((recipients.data as any[]) ?? []).map((r) => r.customer_phone).filter(Boolean)),
        );
        if (phones.length > 0) {
          const replies = await supabase
            .from("customer_messages" as any)
            .select("customer_phone")
            .eq("restaurant_id", restaurantId)
            .eq("direction", "inbound")
            .gte("created_at", startedAt)
            .in("customer_phone", phones)
            .limit(5000);
          replied = new Set(((replies.data as any[]) ?? []).map((r) => r.customer_phone)).size;
        }
      }

      let durationDays = 0;
      if (startedAt && lastSentAt) {
        const ms = new Date(lastSentAt).getTime() - new Date(startedAt).getTime();
        durationDays = Math.max(1, Math.ceil(ms / 86_400_000));
      }

      return {
        total: t,
        sent: s,
        queued: q,
        sending: snd,
        failed: f,
        cancelled: c,
        skipped,
        skippedOptout: so,
        skippedNoRel: sn,
        skippedDailyLimit: sd,
        delivered: deliveredCount ?? 0,
        read: readCount ?? 0,
        replied,
        startedAt,
        lastSentAt,
        durationDays,
        etaDays,
        etaDate,
        pctDone,
      };
    },
  });
}