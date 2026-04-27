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
) {
  return useQuery<CampaignProgress | null>({
    queryKey: ["campaign-progress", campaignId],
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
        etaDays,
        etaDate,
        pctDone,
      };
    },
  });
}