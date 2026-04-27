import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Search, Download, RefreshCw, Loader2 } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  campaignId: string;
  campaignName: string;
}

const STATUS_OPTIONS = [
  { value: "all", label: "Todos" },
  { value: "sent", label: "Enviadas" },
  { value: "queued", label: "Na fila" },
  { value: "sending", label: "Enviando" },
  { value: "failed", label: "Falhadas" },
  { value: "cancelled", label: "Canceladas" },
  { value: "skipped_optout", label: "Opt-out" },
  { value: "skipped_no_relationship", label: "Sem pedido prévio" },
  { value: "skipped_daily_limit", label: "Limite diário" },
];

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  sent: { label: "Enviada", cls: "bg-emerald-500/10 text-emerald-700 border-emerald-200" },
  queued: { label: "Na fila", cls: "bg-amber-500/10 text-amber-700 border-amber-200" },
  sending: { label: "Enviando", cls: "bg-blue-500/10 text-blue-700 border-blue-200" },
  failed: { label: "Falhou", cls: "bg-destructive/10 text-destructive border-destructive/30" },
  cancelled: { label: "Cancelada", cls: "bg-muted text-muted-foreground border-border" },
  skipped_optout: { label: "Opt-out", cls: "bg-muted text-muted-foreground border-border" },
  skipped_no_relationship: { label: "Sem pedido", cls: "bg-muted text-muted-foreground border-border" },
  skipped_daily_limit: { label: "Limite diário", cls: "bg-amber-500/10 text-amber-700 border-amber-200" },
};

const PAGE = 100;

export function CampaignDetailsDrawer({ open, onClose, campaignId, campaignName }: Props) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [retrying, setRetrying] = useState(false);

  const listQuery = useQuery({
    queryKey: ["campaign-recipients", campaignId, statusFilter, search],
    enabled: open && !!campaignId,
    refetchInterval: 30_000,
    queryFn: async () => {
      let q = supabase
        .from("whatsapp_send_queue" as any)
        .select("id, to_phone, customer_name, status, scheduled_for, sent_at, attempts, last_error, created_at")
        .eq("source_id", campaignId)
        .order("created_at", { ascending: true })
        .limit(PAGE);
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      if (search.trim()) {
        const term = search.trim();
        q = q.or(`to_phone.ilike.%${term}%,customer_name.ilike.%${term}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
  });

  const rows = (listQuery.data as any[]) ?? [];

  const retryFailed = async () => {
    setRetrying(true);
    try {
      const { error, count } = await supabase
        .from("whatsapp_send_queue" as any)
        .update({
          status: "queued",
          attempts: 0,
          last_error: null,
          scheduled_for: new Date().toISOString(),
        })
        .eq("source_id", campaignId)
        .eq("status", "failed");
      if (error) throw error;
      toast.success(`Reenfileiradas ${count ?? "as"} mensagens falhadas`);
      qc.invalidateQueries({ queryKey: ["campaign-progress", campaignId] });
      qc.invalidateQueries({ queryKey: ["campaign-recipients", campaignId] });
    } catch (e: any) {
      toast.error(e?.message || "Erro ao reenfileirar");
    } finally {
      setRetrying(false);
    }
  };

  const exportCsv = () => {
    if (rows.length === 0) return;
    const header = ["Telefone", "Cliente", "Status", "Agendado", "Enviado", "Tentativas", "Erro"];
    const lines = rows.map((r) => [
      r.to_phone,
      r.customer_name || "",
      STATUS_LABEL[r.status]?.label || r.status,
      r.scheduled_for ? format(new Date(r.scheduled_for), "dd/MM/yyyy HH:mm") : "",
      r.sent_at ? format(new Date(r.sent_at), "dd/MM/yyyy HH:mm") : "",
      String(r.attempts ?? 0),
      (r.last_error || "").replace(/"/g, "'"),
    ]);
    const csv =
      [header, ...lines].map((row) => row.map((c) => `"${c}"`).join(";")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `campanha-${campaignName.replace(/\W+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-base">Destinatários — {campaignName}</SheetTitle>
        </SheetHeader>

        <div className="mt-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome ou telefone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-[200px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-muted-foreground">
              Mostrando até {PAGE} resultados — use os filtros para refinar.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
                <Download className="h-3.5 w-3.5 mr-1" /> CSV
              </Button>
              <Button size="sm" variant="outline" onClick={retryFailed} disabled={retrying}>
                {retrying ? <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5 mr-1" />}
                Retentar falhadas
              </Button>
            </div>
          </div>

          {listQuery.isLoading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Nenhum destinatário encontrado para os filtros selecionados.
            </p>
          ) : (
            <div className="rounded-md border divide-y">
              {rows.map((r) => {
                const meta = STATUS_LABEL[r.status] || { label: r.status, cls: "" };
                return (
                  <div key={r.id} className="px-3 py-2.5 text-sm flex flex-col gap-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium truncate">{r.customer_name || "(sem nome)"}</p>
                        <p className="text-[11px] text-muted-foreground">{r.to_phone}</p>
                      </div>
                      <Badge variant="outline" className={`text-[10px] shrink-0 ${meta.cls}`}>
                        {meta.label}
                      </Badge>
                    </div>
                    <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-3">
                      {r.sent_at && (
                        <span>✅ Enviada {format(new Date(r.sent_at), "dd/MM HH:mm", { locale: ptBR })}</span>
                      )}
                      {!r.sent_at && r.scheduled_for && (
                        <span>⏱ Agendada {format(new Date(r.scheduled_for), "dd/MM HH:mm", { locale: ptBR })}</span>
                      )}
                      {(r.attempts ?? 0) > 0 && <span>{r.attempts} tentativa(s)</span>}
                      {r.last_error && r.status === "failed" && (
                        <span className="text-destructive truncate">⚠ {r.last_error}</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}