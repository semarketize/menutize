import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import {
  Search,
  Download,
  RefreshCw,
  Loader2,
  Send,
  CheckCheck,
  Eye,
  MessageCircleReply,
  XCircle,
  Users,
  CalendarRange,
  CalendarIcon,
  X,
} from "lucide-react";
import { useCampaignProgress } from "@/hooks/useCampaignProgress";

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

/** Calcula percentual seguro (evita divisão por zero) e arredonda para 1 casa. */
const pct = (numerator: number, denominator: number): string | null => {
  if (!denominator || denominator <= 0) return null;
  const v = (numerator / denominator) * 100;
  // Para taxas baixas/altas, mostramos sem casa decimal quando inteiro.
  return Number.isInteger(v) ? `${v}%` : `${v.toFixed(1)}%`;
};

export function CampaignDetailsDrawer({ open, onClose, campaignId, campaignName }: Props) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [retrying, setRetrying] = useState(false);
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();

  // Busca metadados da campanha (restaurante, agendamento, limite diário)
  const campaignQuery = useQuery({
    queryKey: ["campaign-meta", campaignId],
    enabled: open && !!campaignId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_campaigns")
        .select("id, restaurant_id, created_at, scheduled_for, status")
        .eq("id", campaignId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { data: r } = await supabase
        .from("restaurants")
        .select("whatsapp_daily_limit")
        .eq("id", data.restaurant_id)
        .maybeSingle();
      return { ...data, dailyLimit: r?.whatsapp_daily_limit ?? 150 };
    },
  });

  const meta = campaignQuery.data;
  const progress = useCampaignProgress(
    open ? campaignId : null,
    meta?.dailyLimit ?? 150,
    meta?.restaurant_id ?? null,
  ).data;

  const listQuery = useQuery({
    queryKey: [
      "campaign-recipients",
      campaignId,
      statusFilter,
      search,
      dateFrom?.toISOString() ?? null,
      dateTo?.toISOString() ?? null,
    ],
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
      // Filtro por data de envio (sent_at). Se ainda não enviada, fica fora.
      if (dateFrom) {
        const start = new Date(dateFrom);
        start.setHours(0, 0, 0, 0);
        q = q.gte("sent_at", start.toISOString());
      }
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        q = q.lte("sent_at", end.toISOString());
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

  const fmtDate = (v?: string | null) =>
    v ? format(new Date(v), "dd/MM/yyyy HH:mm:ss") : "";

  const exportCsv = async () => {
    if (rows.length === 0) return;
    const phones = Array.from(new Set(rows.map((r) => r.to_phone).filter(Boolean)));

    // Busca status reais (delivered/read) em customer_messages para esta campanha
    const { data: msgs } = await supabase
      .from("customer_messages" as any)
      .select("customer_phone, status, created_at")
      .eq("source_id", campaignId)
      .eq("direction", "outbound")
      .in("customer_phone", phones);

    // Mantemos o "melhor" status por telefone (read > delivered > sent)
    const rank: Record<string, number> = { sent: 1, delivered: 2, read: 3 };
    const bestByPhone = new Map<string, { status: string; at: string | null }>();
    for (const m of (msgs as any[]) ?? []) {
      const cur = bestByPhone.get(m.customer_phone);
      const nextRank = rank[m.status] ?? 0;
      const curRank = cur ? rank[cur.status] ?? 0 : -1;
      if (nextRank > curRank) {
        bestByPhone.set(m.customer_phone, { status: m.status, at: m.created_at });
      }
    }

    // Busca respostas inbound dos destinatários após o início da campanha
    const repliesByPhone = new Map<string, string>();
    if (progress?.startedAt && meta?.restaurant_id && phones.length > 0) {
      const { data: replies } = await supabase
        .from("customer_messages" as any)
        .select("customer_phone, created_at")
        .eq("restaurant_id", meta.restaurant_id)
        .eq("direction", "inbound")
        .gte("created_at", progress.startedAt)
        .in("customer_phone", phones)
        .order("created_at", { ascending: true });
      for (const r of (replies as any[]) ?? []) {
        if (!repliesByPhone.has(r.customer_phone)) {
          repliesByPhone.set(r.customer_phone, r.created_at);
        }
      }
    }

    // Monta status final do destinatário (failed/cancelled/skipped vencem o status real)
    const finalStatus = (queueStatus: string, realStatus?: string) => {
      if (queueStatus === "failed" || queueStatus === "cancelled" || queueStatus.startsWith("skipped")) {
        return queueStatus;
      }
      return realStatus || queueStatus;
    };

    const header = [
      "Telefone",
      "Cliente",
      "Status final",
      "Status fila",
      "Enviado em",
      "Entregue em",
      "Lido em",
      "Respondeu",
      "Respondeu em",
      "Agendado para",
      "Tentativas",
      "Erro",
    ];

    const lines = rows.map((r) => {
      const real = bestByPhone.get(r.to_phone);
      const final = finalStatus(r.status, real?.status);
      const replyAt = repliesByPhone.get(r.to_phone);
      // "Enviado em": preferimos sent_at da fila; caímos no created_at do customer_messages
      const sentAt = r.sent_at || (real?.status === "sent" ? real.at : null);
      const deliveredAt = real && (real.status === "delivered" || real.status === "read") ? real.at : null;
      const readAt = real?.status === "read" ? real.at : null;
      return [
        r.to_phone,
        r.customer_name || "",
        final,
        r.status,
        fmtDate(sentAt),
        fmtDate(deliveredAt),
        fmtDate(readAt),
        replyAt ? "Sim" : "Não",
        fmtDate(replyAt),
        fmtDate(r.scheduled_for),
        String(r.attempts ?? 0),
        (r.last_error || "").replace(/"/g, "'"),
      ];
    });

    const csv = [header, ...lines]
      .map((row) => row.map((c) => `"${String(c)}"`).join(";"))
      .join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `campanha-${campaignName.replace(/\W+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`CSV exportado com ${lines.length} destinatário(s)`);
  };

  // ---- Período da campanha ----
  const startDate = progress?.startedAt
    ? new Date(progress.startedAt)
    : meta?.scheduled_for
      ? new Date(meta.scheduled_for)
      : meta?.created_at
        ? new Date(meta.created_at)
        : null;

  const endDate = progress?.etaDate
    ? new Date(progress.etaDate)
    : progress?.lastSentAt
      ? new Date(progress.lastSentAt)
      : null;

  const periodLabel = (() => {
    if (!startDate) return "—";
    const start = format(startDate, "dd/MM/yyyy", { locale: ptBR });
    if (!endDate) return `Desde ${start}`;
    const end = format(endDate, "dd/MM/yyyy", { locale: ptBR });
    return start === end ? start : `${start} → ${end}`;
  })();

  const durationLabel = (() => {
    if (progress?.etaDays && progress.etaDays > 0) {
      return `~${progress.etaDays} dia${progress.etaDays > 1 ? "s" : ""} restantes`;
    }
    if (progress?.durationDays && progress.durationDays > 0) {
      return `${progress.durationDays} dia${progress.durationDays > 1 ? "s" : ""} de envio`;
    }
    if (meta?.scheduled_for && !progress?.startedAt) {
      return `Inicia ${format(new Date(meta.scheduled_for), "dd/MM 'às' HH:mm", { locale: ptBR })}`;
    }
    return "Envio único";
  })();

  // Bases para taxas:
  // - Entrega/leitura usam "enviadas" como base (não faz sentido medir entrega
  //   sobre quem nem foi enviado por estar na fila ainda).
  // - Resposta usa "entregues" se houver, senão cai para "enviadas".
  const sentBase = progress?.sent ?? 0;
  const deliveredBase = progress?.delivered ?? 0;
  const replyBase = deliveredBase > 0 ? deliveredBase : sentBase;

  const deliveredPct = pct(progress?.delivered ?? 0, sentBase);
  const readPct = pct(progress?.read ?? 0, sentBase);
  const repliedPct = pct(progress?.replied ?? 0, replyBase);

  const metrics: Array<{
    key: string;
    label: string;
    value: number;
    Icon: typeof Send;
    cls: string;
    rate?: string | null;
    rateTitle?: string;
  }> = [
    { key: "total", label: "Destinatários", value: progress?.total ?? 0, Icon: Users, cls: "text-foreground" },
    { key: "sent", label: "Enviadas", value: progress?.sent ?? 0, Icon: Send, cls: "text-blue-600" },
    {
      key: "delivered",
      label: "Entregues",
      value: progress?.delivered ?? 0,
      Icon: CheckCheck,
      cls: "text-emerald-600",
      rate: deliveredPct,
      rateTitle: "Percentual sobre o total de mensagens enviadas",
    },
    {
      key: "read",
      label: "Lidas",
      value: progress?.read ?? 0,
      Icon: Eye,
      cls: "text-violet-600",
      rate: readPct,
      rateTitle: "Percentual sobre o total de mensagens enviadas",
    },
    {
      key: "replied",
      label: "Com resposta",
      value: progress?.replied ?? 0,
      Icon: MessageCircleReply,
      cls: "text-primary",
      rate: repliedPct,
      rateTitle:
        deliveredBase > 0
          ? "Percentual sobre o total de mensagens entregues"
          : "Percentual sobre o total de mensagens enviadas",
    },
    { key: "failed", label: "Falhas", value: progress?.failed ?? 0, Icon: XCircle, cls: "text-destructive" },
  ];

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="text-base">{campaignName}</SheetTitle>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {/* Período + duração */}
          <div className="rounded-lg border bg-muted/30 p-3 flex items-start gap-3">
            <CalendarRange className="h-4 w-4 mt-0.5 text-muted-foreground shrink-0" />
            <div className="text-xs space-y-0.5 min-w-0">
              <p className="font-medium text-foreground">{periodLabel}</p>
              <p className="text-muted-foreground">{durationLabel}</p>
              {meta?.scheduled_for && !progress?.startedAt && (
                <p className="text-[11px] text-muted-foreground">
                  Agendada para {format(new Date(meta.scheduled_for), "dd 'de' MMMM 'às' HH:mm", { locale: ptBR })}
                </p>
              )}
            </div>
          </div>

          {/* Métricas com taxas % */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {metrics.map(({ key, label, value, Icon, cls, rate, rateTitle }) => (
              <div key={key} className="rounded-lg border p-2.5 bg-background">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Icon className={`h-3.5 w-3.5 ${cls}`} />
                  {label}
                </div>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className={`text-xl font-semibold tabular-nums ${cls}`}>{value}</p>
                  {rate && (
                    <span
                      className="text-[11px] font-medium text-muted-foreground tabular-nums"
                      title={rateTitle}
                    >
                      {rate}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="border-t pt-3">
            <p className="text-xs font-medium mb-2">Destinatários</p>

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

            {/* Filtro por intervalo de envio */}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-[11px] text-muted-foreground">Enviado entre:</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "h-8 px-2 text-xs font-normal",
                      !dateFrom && "text-muted-foreground",
                    )}
                  >
                    <CalendarIcon className="h-3.5 w-3.5 mr-1" />
                    {dateFrom ? format(dateFrom, "dd/MM/yyyy", { locale: ptBR }) : "Data inicial"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateFrom}
                    onSelect={setDateFrom}
                    disabled={(d) => (dateTo ? d > dateTo : false)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              <span className="text-[11px] text-muted-foreground">e</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      "h-8 px-2 text-xs font-normal",
                      !dateTo && "text-muted-foreground",
                    )}
                  >
                    <CalendarIcon className="h-3.5 w-3.5 mr-1" />
                    {dateTo ? format(dateTo, "dd/MM/yyyy", { locale: ptBR }) : "Data final"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dateTo}
                    onSelect={setDateTo}
                    disabled={(d) => (dateFrom ? d < dateFrom : false)}
                    initialFocus
                    className={cn("p-3 pointer-events-auto")}
                  />
                </PopoverContent>
              </Popover>
              {(dateFrom || dateTo) && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-muted-foreground"
                  onClick={() => {
                    setDateFrom(undefined);
                    setDateTo(undefined);
                  }}
                >
                  <X className="h-3.5 w-3.5 mr-1" /> Limpar datas
                </Button>
              )}
              {(dateFrom || dateTo) && (
                <span className="text-[11px] text-muted-foreground">
                  · Mostrando apenas mensagens já enviadas no intervalo
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 mt-2">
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
              <div className="space-y-2 mt-2">
                {[...Array(6)].map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Nenhum destinatário encontrado para os filtros selecionados.
              </p>
            ) : (
              <div className="rounded-md border divide-y mt-2">
                {rows.map((r) => {
                  const statusMeta = STATUS_LABEL[r.status] || { label: r.status, cls: "" };
                  return (
                    <div key={r.id} className="px-3 py-2.5 text-sm flex flex-col gap-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium truncate">{r.customer_name || "(sem nome)"}</p>
                          <p className="text-[11px] text-muted-foreground">{r.to_phone}</p>
                        </div>
                        <Badge variant="outline" className={`text-[10px] shrink-0 ${statusMeta.cls}`}>
                          {statusMeta.label}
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
        </div>
      </SheetContent>
    </Sheet>
  );
}