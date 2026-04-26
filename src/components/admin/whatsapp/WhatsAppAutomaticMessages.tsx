import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Check, CheckCheck, AlertCircle, Loader2, RefreshCw, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import { toast } from "sonner";

interface Props { restaurantId: string }

interface Log {
  id: string;
  to_phone: string;
  status: string;
  provider_status: string | null;
  direction: string;
  message_type: string;
  template_name: string | null;
  error_message: string | null;
  payload: any;
  sent_at: string | null;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  order_id: string | null;
  created_at: string;
}

function StatusBadge({ log }: { log: Log }) {
  if (log.status === "failed" || log.failed_at) {
    return <Badge variant="destructive" className="gap-1"><AlertCircle className="h-3 w-3" /> Falhou</Badge>;
  }
  if (log.status === "read" || log.read_at) {
    return <Badge className="gap-1 bg-sky-500 hover:bg-sky-500"><CheckCheck className="h-3 w-3" /> Lida</Badge>;
  }
  if (log.status === "delivered" || log.delivered_at) {
    return <Badge variant="secondary" className="gap-1"><CheckCheck className="h-3 w-3" /> Entregue</Badge>;
  }
  if (log.status === "sent") {
    return <Badge variant="outline" className="gap-1"><Check className="h-3 w-3" /> Enviada</Badge>;
  }
  return <Badge variant="outline">{log.status}</Badge>;
}

export function WhatsAppAutomaticMessages({ restaurantId }: Props) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const logsQuery = useQuery({
    queryKey: ["whatsapp-auto-logs", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_messages_log")
        .select("id, to_phone, status, provider_status, direction, message_type, template_name, error_message, payload, sent_at, delivered_at, read_at, failed_at, order_id, created_at")
        .eq("restaurant_id", restaurantId)
        .eq("direction", "outbound")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return (data || []) as Log[];
    },
  });

  const logs = logsQuery.data || [];

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      const origin = l.payload?.origin || "manual";
      if (typeFilter !== "all" && origin !== typeFilter) return false;
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (search.trim() && !l.to_phone.includes(search.trim())) return false;
      return true;
    });
  }, [logs, typeFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const sevenDays = new Date(Date.now() - 7 * 86400000);
    let sentToday = 0, delivered7 = 0, failed7 = 0, total7 = 0;
    for (const l of logs) {
      const d = new Date(l.created_at);
      if (d >= today) sentToday++;
      if (d >= sevenDays) {
        total7++;
        if (l.delivered_at || l.read_at) delivered7++;
        if (l.status === "failed") failed7++;
      }
    }
    return {
      sentToday,
      deliveryRate: total7 > 0 ? Math.round((delivered7 / total7) * 100) : 0,
      failed7,
      total7,
    };
  }, [logs]);

  const resend = async (log: Log) => {
    const text = log.payload?.message || log.payload?.variables?.join?.("\n") || "";
    if (!text) {
      toast.error("Mensagem original sem texto. Envie manualmente pela aba Conversas.");
      return;
    }
    try {
      await invokeWhatsAppSend({
        restaurant_id: restaurantId,
        to_phone: log.to_phone,
        message: text,
        message_type: log.message_type || "manual",
      });
      toast.success("Mensagem reenviada");
      logsQuery.refetch();
    } catch (err: any) {
      toast.error(err?.message || "Falha ao reenviar");
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-4">
        <StatCard label="Enviadas hoje" value={String(stats.sentToday)} />
        <StatCard label="Taxa de entrega 7d" value={`${stats.deliveryRate}%`} />
        <StatCard label="Falhas 7d" value={String(stats.failed7)} tone={stats.failed7 > 0 ? "danger" : "default"} />
        <StatCard label="Total 7d" value={String(stats.total7)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por telefone…" className="h-9 pl-9" />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-9 w-[180px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            <SelectItem value="order_status">Status de pedido</SelectItem>
            <SelectItem value="automation">Automação</SelectItem>
            <SelectItem value="campaign">Campanha</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-9 w-[160px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="sent">Enviada</SelectItem>
            <SelectItem value="delivered">Entregue</SelectItem>
            <SelectItem value="read">Lida</SelectItem>
            <SelectItem value="failed">Falhou</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" onClick={() => logsQuery.refetch()} disabled={logsQuery.isFetching}>
          <RefreshCw className={cn("h-4 w-4", logsQuery.isFetching && "animate-spin")} />
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <ScrollArea className="h-[520px]">
            {logsQuery.isLoading ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-6 py-16 text-center text-sm text-muted-foreground">
                Nenhuma mensagem encontrada com esses filtros.
              </div>
            ) : (
              <div className="divide-y">
                {filtered.map((log) => {
                  const origin = log.payload?.origin || "manual";
                  const text = log.payload?.message || log.payload?.caption || "";
                  return (
                    <div key={log.id} className="grid gap-2 px-4 py-3 md:grid-cols-[140px,1fr,auto] md:items-center">
                      <div className="space-y-1">
                        <p className="text-xs font-medium">{log.to_phone}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {format(new Date(log.created_at), "dd/MM HH:mm", { locale: ptBR })}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <div className="mb-1 flex items-center gap-2">
                          <Badge variant="outline" className="text-[10px]">{origin}</Badge>
                          {log.template_name && <span className="text-[10px] text-muted-foreground">{log.template_name}</span>}
                        </div>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{text || "—"}</p>
                        {log.error_message && (
                          <p className="mt-1 text-[11px] text-destructive">{log.error_message}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge log={log} />
                        {log.status === "failed" && (
                          <Button size="sm" variant="outline" onClick={() => resend(log)}>Reenviar</Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  );
}

function StatCard({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "danger" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={cn("mt-1 text-2xl font-semibold", tone === "danger" ? "text-destructive" : "text-foreground")}>{value}</p>
      </CardContent>
    </Card>
  );
}