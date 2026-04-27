import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useCampaignProgress } from "@/hooks/useCampaignProgress";
import { CampaignDetailsDrawer } from "./CampaignDetailsDrawer";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Eye, PauseCircle, PlayCircle, XCircle, CalendarClock, Loader2 } from "lucide-react";

interface Props {
  campaign: {
    id: string;
    name: string;
    type: string;
    status: string;
    sent_count: number;
    created_at: string;
    scheduled_for?: string | null;
  };
  dailyLimit: number;
}

export function CampaignProgressCard({ campaign, dailyLimit }: Props) {
  const qc = useQueryClient();
  const [openDetails, setOpenDetails] = useState(false);
  const [acting, setActing] = useState(false);

  const { data: progress, isLoading } = useCampaignProgress(campaign.id, dailyLimit);

  const remaining = (progress?.queued ?? 0) + (progress?.sending ?? 0);
  const isActive = remaining > 0;
  const isPausedAll = (progress?.cancelled ?? 0) > 0 && remaining === 0 && (progress?.sent ?? 0) < (progress?.total ?? 0);

  const pause = async () => {
    if (!confirm(`Pausar o envio das ${remaining} mensagens restantes? Você pode retomar depois.`)) return;
    setActing(true);
    try {
      const { error } = await supabase
        .from("whatsapp_send_queue" as any)
        .update({ status: "cancelled", last_error: "paused_by_admin" })
        .eq("source_id", campaign.id)
        .in("status", ["queued"]);
      if (error) throw error;
      toast.success("Envio pausado");
      qc.invalidateQueries({ queryKey: ["campaign-progress", campaign.id] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao pausar");
    } finally {
      setActing(false);
    }
  };

  const resume = async () => {
    setActing(true);
    try {
      const { error } = await supabase
        .from("whatsapp_send_queue" as any)
        .update({
          status: "queued",
          last_error: null,
          scheduled_for: new Date().toISOString(),
        })
        .eq("source_id", campaign.id)
        .eq("status", "cancelled")
        .eq("last_error", "paused_by_admin");
      if (error) throw error;
      toast.success("Envio retomado");
      qc.invalidateQueries({ queryKey: ["campaign-progress", campaign.id] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao retomar");
    } finally {
      setActing(false);
    }
  };

  const cancelAll = async () => {
    if (!confirm("Cancelar TODAS as mensagens restantes? Esta ação não pode ser desfeita.")) return;
    setActing(true);
    try {
      const { error } = await supabase
        .from("whatsapp_send_queue" as any)
        .update({ status: "cancelled", last_error: "cancelled_by_admin" })
        .eq("source_id", campaign.id)
        .in("status", ["queued", "sending"]);
      if (error) throw error;
      toast.success("Mensagens canceladas");
      qc.invalidateQueries({ queryKey: ["campaign-progress", campaign.id] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao cancelar");
    } finally {
      setActing(false);
    }
  };

  const total = progress?.total ?? campaign.sent_count;
  const pct = progress?.pctDone ?? (campaign.status === "sent" && total > 0 ? 100 : 0);

  const isScheduled = campaign.status === "scheduled" && !!campaign.scheduled_for && new Date(campaign.scheduled_for).getTime() > Date.now();
  const isFailed = campaign.status === "failed";

  return (
    <>
      <Card className="border-border/40">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-semibold text-sm">{campaign.name}</p>
                <Badge variant="outline" className="text-[10px]">{campaign.type}</Badge>
                {isScheduled && (
                  <Badge className="text-[10px] bg-violet-500/15 text-violet-700 border-violet-200" variant="outline">
                    Agendada
                  </Badge>
                )}
                {isFailed && (
                  <Badge className="text-[10px]" variant="destructive">Falha</Badge>
                )}
                {isActive && !isScheduled && (
                  <Badge className="text-[10px] bg-blue-500/15 text-blue-700 border-blue-200" variant="outline">Em andamento</Badge>
                )}
                {isPausedAll && <Badge className="text-[10px]" variant="secondary">Pausada</Badge>}
                {!isActive && !isPausedAll && !isScheduled && !isFailed && total > 0 && (
                  <Badge className="text-[10px] bg-emerald-500/10 text-emerald-700 border-emerald-200" variant="outline">Concluída</Badge>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Criada em {format(new Date(campaign.created_at), "dd/MM/yyyy HH:mm", { locale: ptBR })}
              </p>
              {isScheduled && campaign.scheduled_for && (
                <p className="text-[11px] text-violet-700 mt-0.5 flex items-center gap-1">
                  <CalendarClock className="h-3 w-3" />
                  Início programado: <strong>
                    {format(new Date(campaign.scheduled_for), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </strong>
                </p>
              )}
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {isActive && (
                <Button size="sm" variant="outline" onClick={pause} disabled={acting}>
                  {acting ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <PauseCircle className="h-3.5 w-3.5 mr-1" />}
                  Pausar
                </Button>
              )}
              {isPausedAll && (
                <Button size="sm" variant="default" onClick={resume} disabled={acting}>
                  {acting ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <PlayCircle className="h-3.5 w-3.5 mr-1" />}
                  Retomar
                </Button>
              )}
              {(isActive || isPausedAll) && (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={cancelAll} disabled={acting}>
                  <XCircle className="h-3.5 w-3.5 mr-1" /> Cancelar
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setOpenDetails(true)}>
                <Eye className="h-3.5 w-3.5 mr-1" /> Detalhes
              </Button>
            </div>
          </div>

          {/* Barra de progresso */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>
                {isLoading
                  ? "Carregando…"
                  : `${(progress?.sent ?? 0).toLocaleString("pt-BR")} de ${total.toLocaleString("pt-BR")} enviadas`}
              </span>
              <span>{pct}%</span>
            </div>
            <Progress value={pct} className="h-2" />
          </div>

          {/* Status detalhados */}
          {progress && total > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <Stat color="emerald" label="Enviadas" value={progress.sent} />
              <Stat color="amber" label="Na fila" value={progress.queued + progress.sending} />
              <Stat color="muted" label="Puladas" value={progress.skipped} />
              <Stat color="destructive" label="Falhadas" value={progress.failed} />
            </div>
          )}

          {/* ETA */}
          {progress && progress.etaDays > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted/30 rounded-md px-2.5 py-1.5">
              <CalendarClock className="h-3.5 w-3.5 text-primary" />
              <span>
                Conclusão prevista: <strong className="text-foreground">
                  {progress.etaDate ? format(new Date(progress.etaDate), "dd 'de' MMM", { locale: ptBR }) : "—"}
                </strong>
                {" "}(~{progress.etaDays} dia{progress.etaDays === 1 ? "" : "s"} no limite de {dailyLimit}/dia).
                Envio gradual respeitando janela horária e anti-banimento.
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      <CampaignDetailsDrawer
        open={openDetails}
        onClose={() => setOpenDetails(false)}
        campaignId={campaign.id}
        campaignName={campaign.name}
      />
    </>
  );
}

function Stat({
  color,
  label,
  value,
}: {
  color: "emerald" | "amber" | "muted" | "destructive";
  label: string;
  value: number;
}) {
  const cls =
    color === "emerald"
      ? "bg-emerald-500/10 text-emerald-700 border-emerald-200"
      : color === "amber"
        ? "bg-amber-500/10 text-amber-700 border-amber-200"
        : color === "destructive"
          ? "bg-destructive/10 text-destructive border-destructive/30"
          : "bg-muted text-muted-foreground border-border";
  return (
    <div className={`rounded-md border px-2 py-1.5 ${cls}`}>
      <p className="text-[10px] uppercase opacity-80">{label}</p>
      <p className="font-semibold">{value.toLocaleString("pt-BR")}</p>
    </div>
  );
}