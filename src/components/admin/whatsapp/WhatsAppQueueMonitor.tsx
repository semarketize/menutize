import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { Clock, ShieldCheck, PauseCircle, PlayCircle, Send, AlertTriangle, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

interface Props {
  restaurantId: string;
}

interface RestaurantSettings {
  whatsapp_daily_limit: number;
  whatsapp_send_window_start: number;
  whatsapp_send_window_end: number;
  whatsapp_min_interval_seconds: number;
  whatsapp_queue_paused: boolean;
}

export function WhatsAppQueueMonitor({ restaurantId }: Props) {
  const qc = useQueryClient();
  const [savingSettings, setSavingSettings] = useState(false);
  const { isSuperAdmin } = useAuth();

  const settingsQuery = useQuery({
    queryKey: ["wa-restaurant-settings", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("whatsapp_daily_limit, whatsapp_send_window_start, whatsapp_send_window_end, whatsapp_min_interval_seconds, whatsapp_queue_paused")
        .eq("id", restaurantId)
        .maybeSingle();
      if (error) throw error;
      return data as RestaurantSettings | null;
    },
  });

  const queueQuery = useQuery({
    queryKey: ["wa-queue-stats", restaurantId],
    enabled: !!restaurantId,
    refetchInterval: 15_000,
    queryFn: async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const isoToday = today.toISOString();

      const [{ count: queued }, { count: sentToday }, { count: failedToday }, { count: skippedToday }] = await Promise.all([
        supabase.from("whatsapp_send_queue" as any).select("id", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId).eq("status", "queued"),
        supabase.from("whatsapp_send_queue" as any).select("id", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId).eq("status", "sent").gte("sent_at", isoToday),
        supabase.from("whatsapp_send_queue" as any).select("id", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId).eq("status", "failed").gte("created_at", isoToday),
        supabase.from("whatsapp_send_queue" as any).select("id", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId).in("status", ["skipped_optout", "skipped_no_relationship", "skipped_daily_limit"])
          .gte("created_at", isoToday),
      ]);

      const { count: optoutCount } = await supabase
        .from("whatsapp_opt_outs" as any).select("id", { count: "exact", head: true })
        .eq("restaurant_id", restaurantId);

      return {
        queued: queued ?? 0,
        sentToday: sentToday ?? 0,
        failedToday: failedToday ?? 0,
        skippedToday: skippedToday ?? 0,
        optoutCount: optoutCount ?? 0,
      };
    },
  });

  const [draft, setDraft] = useState<RestaurantSettings | null>(null);
  useEffect(() => {
    if (settingsQuery.data) setDraft(settingsQuery.data);
  }, [settingsQuery.data]);

  const saveSettings = async (patch: Partial<RestaurantSettings>) => {
    if (!draft) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    setSavingSettings(true);
    try {
      const { error } = await supabase.from("restaurants").update(patch).eq("id", restaurantId);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["wa-restaurant-settings", restaurantId] });
      toast.success("Configuração salva");
    } catch (e: any) {
      toast.error(e?.message || "Erro ao salvar");
    } finally {
      setSavingSettings(false);
    }
  };

  const cancelAllQueued = async () => {
    if (!confirm("Cancelar todas as mensagens ainda na fila? Ação não pode ser desfeita.")) return;
    const { error } = await supabase
      .from("whatsapp_send_queue" as any)
      .update({ status: "cancelled", last_error: "cancelled_by_admin" })
      .eq("restaurant_id", restaurantId)
      .eq("status", "queued");
    if (error) {
      toast.error("Erro ao cancelar");
      return;
    }
    toast.success("Mensagens canceladas");
    qc.invalidateQueries({ queryKey: ["wa-queue-stats", restaurantId] });
  };

  const stats = queueQuery.data;
  const limit = draft?.whatsapp_daily_limit ?? 80;
  const usedPct = stats ? Math.min(100, Math.round((stats.sentToday / Math.max(1, limit)) * 100)) : 0;

  return (
    <Card className="border-border/40">
      <CardContent className="p-4 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <p className="text-sm font-semibold">Fila de envio anti-banimento</p>
            {draft?.whatsapp_queue_paused && (
              <Badge variant="destructive" className="text-[10px]">PAUSADA</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            {draft && (
              <Button
                size="sm"
                variant={draft.whatsapp_queue_paused ? "default" : "outline"}
                onClick={() => saveSettings({ whatsapp_queue_paused: !draft.whatsapp_queue_paused })}
                disabled={savingSettings}
              >
                {draft.whatsapp_queue_paused ? (
                  <><PlayCircle className="h-4 w-4 mr-1" /> Retomar fila</>
                ) : (
                  <><PauseCircle className="h-4 w-4 mr-1" /> Pausar fila</>
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Métricas */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Na fila</p>
            <p className="text-lg font-semibold flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-warning" />
              {stats?.queued ?? "—"}
            </p>
          </div>
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Enviadas hoje</p>
            <p className="text-lg font-semibold flex items-center gap-1">
              <Send className="h-3.5 w-3.5 text-success" />
              {stats?.sentToday ?? "—"} <span className="text-xs text-muted-foreground font-normal">/ {limit}</span>
            </p>
          </div>
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Puladas hoje</p>
            <p className="text-lg font-semibold">{stats?.skippedToday ?? "—"}</p>
          </div>
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Falhas hoje</p>
            <p className="text-lg font-semibold flex items-center gap-1">
              <AlertTriangle className="h-3.5 w-3.5 text-destructive" />
              {stats?.failedToday ?? "—"}
            </p>
          </div>
          <div className="rounded-md border bg-muted/30 p-2">
            <p className="text-[10px] uppercase text-muted-foreground">Opt-outs</p>
            <p className="text-lg font-semibold">{stats?.optoutCount ?? "—"}</p>
          </div>
        </div>

        {/* Barra de uso do limite diário */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Cota diária</span>
            <span>{usedPct}% usado</span>
          </div>
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full transition-all ${usedPct >= 90 ? "bg-destructive" : usedPct >= 70 ? "bg-amber-500" : "bg-primary"}`}
              style={{ width: `${usedPct}%` }}
            />
          </div>
        </div>

        {/* Configurações inline */}
        {draft && isSuperAdmin && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t">
            <div className="space-y-1">
              <Label className="text-[11px]">Limite por dia</Label>
              <Input
                type="number"
                min={1}
                max={500}
                value={draft.whatsapp_daily_limit}
                onChange={(e) => setDraft({ ...draft, whatsapp_daily_limit: Number(e.target.value) })}
                onBlur={(e) => saveSettings({ whatsapp_daily_limit: Number(e.target.value) })}
                className="h-8"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Janela início (h)</Label>
              <Input
                type="number"
                min={0}
                max={23}
                value={draft.whatsapp_send_window_start}
                onChange={(e) => setDraft({ ...draft, whatsapp_send_window_start: Number(e.target.value) })}
                onBlur={(e) => saveSettings({ whatsapp_send_window_start: Number(e.target.value) })}
                className="h-8"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Janela fim (h)</Label>
              <Input
                type="number"
                min={0}
                max={23}
                value={draft.whatsapp_send_window_end}
                onChange={(e) => setDraft({ ...draft, whatsapp_send_window_end: Number(e.target.value) })}
                onBlur={(e) => saveSettings({ whatsapp_send_window_end: Number(e.target.value) })}
                className="h-8"
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px]">Intervalo (s)</Label>
              <Input
                type="number"
                min={5}
                max={120}
                value={draft.whatsapp_min_interval_seconds}
                onChange={(e) => setDraft({ ...draft, whatsapp_min_interval_seconds: Number(e.target.value) })}
                onBlur={(e) => saveSettings({ whatsapp_min_interval_seconds: Number(e.target.value) })}
                className="h-8"
              />
            </div>
          </div>
        )}

        {/* Visão somente leitura para administradores de restaurante.
            Os limites são definidos pela plataforma (super admin) para evitar banimento do número. */}
        {draft && !isSuperAdmin && (
          <div className="space-y-2 pt-2 border-t">
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Lock className="h-3 w-3" />
              Limites definidos pela plataforma — alteráveis apenas pelo suporte.
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-md border bg-muted/20 p-2">
                <p className="text-[10px] uppercase text-muted-foreground">Limite por dia</p>
                <p className="text-sm font-semibold">{draft.whatsapp_daily_limit} msgs</p>
              </div>
              <div className="rounded-md border bg-muted/20 p-2">
                <p className="text-[10px] uppercase text-muted-foreground">Janela início</p>
                <p className="text-sm font-semibold">{String(draft.whatsapp_send_window_start).padStart(2, "0")}:00</p>
              </div>
              <div className="rounded-md border bg-muted/20 p-2">
                <p className="text-[10px] uppercase text-muted-foreground">Janela fim</p>
                <p className="text-sm font-semibold">{String(draft.whatsapp_send_window_end).padStart(2, "0")}:00</p>
              </div>
              <div className="rounded-md border bg-muted/20 p-2">
                <p className="text-[10px] uppercase text-muted-foreground">Intervalo mín.</p>
                <p className="text-sm font-semibold">{draft.whatsapp_min_interval_seconds}s</p>
              </div>
            </div>
          </div>
        )}

        {(stats?.queued ?? 0) > 0 && (
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" className="text-destructive" onClick={cancelAllQueued}>
              Cancelar mensagens na fila
            </Button>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          A fila envia gradualmente respeitando intervalo entre mensagens (com variação aleatória),
          janela horária, limite diário, e pula automaticamente clientes que pediram <strong>PARAR</strong> ou
          que nunca compraram do seu restaurante.
        </p>
      </CardContent>
    </Card>
  );
}