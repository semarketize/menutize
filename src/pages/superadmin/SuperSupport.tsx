import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, MessageSquare } from "lucide-react";
import { LiveChatBoard } from "@/components/superadmin/LiveChatBoard";

function statusBadge(status: string) {
  const map: Record<string, string> = {
    open: "bg-warning/10 text-warning border-warning/30",
    in_progress: "bg-primary/10 text-primary border-primary/30",
    resolved: "bg-success/10 text-success border-success/30",
    closed: "bg-muted text-muted-foreground border-border",
    new: "bg-warning/10 text-warning border-warning/30",
    reviewed: "bg-primary/10 text-primary border-primary/30",
    planned: "bg-primary/10 text-primary border-primary/30",
    done: "bg-success/10 text-success border-success/30",
    dismissed: "bg-muted text-muted-foreground border-border",
  };
  return map[status] || "bg-muted";
}

function priorityBadge(p: string) {
  if (p === "alta") return "bg-destructive/10 text-destructive border-destructive/30";
  if (p === "baixa") return "bg-muted text-muted-foreground border-border";
  return "bg-primary/10 text-primary border-primary/30";
}

export default function SuperSupport() {
  const { isSuperAdmin, loading: authLoading } = useAuth();
  const ready = !authLoading && isSuperAdmin;

  const liveQueueQuery = useQuery({
    queryKey: ["super-live-queue-count"],
    enabled: ready,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("support_chat_sessions")
        .select("id", { count: "exact", head: true })
        .eq("status", "waiting");
      if (error) throw error;
      return count || 0;
    },
  });
  const liveQueueCount = liveQueueQuery.data || 0;

  const ticketsQuery = useQuery({
    queryKey: ["super-support-tickets"],
    enabled: ready,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("support_tickets")
        .select("*, restaurants(name)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data || [];
    },
  });

  const feedbackQuery = useQuery({
    queryKey: ["super-platform-feedback"],
    enabled: ready,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("platform_feedback")
        .select("*, restaurants(name)")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data || [];
    },
  });

  const [activeTicket, setActiveTicket] = useState<any | null>(null);
  const [activeFeedback, setActiveFeedback] = useState<any | null>(null);

  const npsMetrics = useMemo(() => {
    const nps = (feedbackQuery.data || []).filter((f: any) => f.type === "nps" && f.nps_score !== null);
    const total = nps.length;
    if (!total) return { total: 0, score: 0, promoters: 0, neutrals: 0, detractors: 0 };
    const promoters = nps.filter((f: any) => f.nps_score >= 9).length;
    const detractors = nps.filter((f: any) => f.nps_score <= 6).length;
    const neutrals = total - promoters - detractors;
    const score = Math.round(((promoters - detractors) / total) * 100);
    return { total, score, promoters, neutrals, detractors };
  }, [feedbackQuery.data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Atendimento</h1>
        <p className="text-sm text-muted-foreground">Chamados de suporte, sugestões e NPS dos restaurantes.</p>
      </div>

      <Tabs defaultValue="live">
        <TabsList>
          <TabsTrigger value="live">Chat ao vivo {liveQueueCount > 0 && <Badge variant="destructive" className="ml-1.5 h-5 min-w-5 px-1.5">{liveQueueCount}</Badge>}</TabsTrigger>
          <TabsTrigger value="tickets">Tickets ({ticketsQuery.data?.filter((t: any) => t.status === "open").length || 0})</TabsTrigger>
          <TabsTrigger value="feedback">Feedback ({feedbackQuery.data?.filter((f: any) => f.status === "new" && f.type !== "nps").length || 0})</TabsTrigger>
          <TabsTrigger value="nps">NPS</TabsTrigger>
        </TabsList>

        <TabsContent value="live" className="pt-4">
          <LiveChatBoard />
        </TabsContent>

        <TabsContent value="tickets" className="space-y-3 pt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurante</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Prioridade</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Criado em</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ticketsQuery.isLoading ? (
                    <TableRow><TableCell colSpan={6} className="text-center py-6"><Loader2 className="h-4 w-4 animate-spin inline" /></TableCell></TableRow>
                  ) : !ticketsQuery.data?.length ? (
                    <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Nenhum chamado.</TableCell></TableRow>
                  ) : (
                    ticketsQuery.data.map((t: any) => (
                      <TableRow key={t.id} className="cursor-pointer" onClick={() => setActiveTicket(t)}>
                        <TableCell className="font-medium">{t.restaurants?.name || "—"}</TableCell>
                        <TableCell>{t.subject}</TableCell>
                        <TableCell><Badge variant="outline">{t.category}</Badge></TableCell>
                        <TableCell><Badge className={priorityBadge(t.priority)}>{t.priority}</Badge></TableCell>
                        <TableCell><Badge className={statusBadge(t.status)}>{t.status}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{new Date(t.created_at).toLocaleString("pt-BR")}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="feedback" className="space-y-3 pt-4">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurante</TableHead>
                    <TableHead>Tipo</TableHead>
                    <TableHead>Mensagem</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Criado em</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {feedbackQuery.isLoading ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-6"><Loader2 className="h-4 w-4 animate-spin inline" /></TableCell></TableRow>
                  ) : !feedbackQuery.data?.filter((f: any) => f.type !== "nps").length ? (
                    <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Nenhum feedback.</TableCell></TableRow>
                  ) : (
                    feedbackQuery.data.filter((f: any) => f.type !== "nps").map((f: any) => (
                      <TableRow key={f.id} className="cursor-pointer" onClick={() => setActiveFeedback(f)}>
                        <TableCell className="font-medium">{f.restaurants?.name || "—"}</TableCell>
                        <TableCell><Badge variant="outline">{f.type}</Badge></TableCell>
                        <TableCell className="max-w-md truncate text-sm">{f.message}</TableCell>
                        <TableCell><Badge className={statusBadge(f.status)}>{f.status}</Badge></TableCell>
                        <TableCell className="text-xs text-muted-foreground">{new Date(f.created_at).toLocaleString("pt-BR")}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="nps" className="space-y-4 pt-4">
          <div className="grid gap-3 md:grid-cols-4">
            <Card><CardHeader className="pb-2"><CardDescription>NPS Score</CardDescription><CardTitle className="text-3xl">{npsMetrics.score}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>Promotores</CardDescription><CardTitle className="text-3xl text-success">{npsMetrics.promoters}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>Neutros</CardDescription><CardTitle className="text-3xl">{npsMetrics.neutrals}</CardTitle></CardHeader></Card>
            <Card><CardHeader className="pb-2"><CardDescription>Detratores</CardDescription><CardTitle className="text-3xl text-destructive">{npsMetrics.detractors}</CardTitle></CardHeader></Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Respostas NPS ({npsMetrics.total})</CardTitle></CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Restaurante</TableHead>
                    <TableHead>Nota</TableHead>
                    <TableHead>Categoria</TableHead>
                    <TableHead>Comentário</TableHead>
                    <TableHead>Data</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(feedbackQuery.data || []).filter((f: any) => f.type === "nps").map((f: any) => (
                    <TableRow key={f.id}>
                      <TableCell className="font-medium">{f.restaurants?.name || "—"}</TableCell>
                      <TableCell><Badge>{f.nps_score}</Badge></TableCell>
                      <TableCell><Badge variant="outline">{f.nps_category}</Badge></TableCell>
                      <TableCell className="max-w-md truncate text-sm">{f.message || "—"}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{new Date(f.created_at).toLocaleString("pt-BR")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <TicketSheet ticket={activeTicket} onClose={() => setActiveTicket(null)} />
      <FeedbackSheet feedback={activeFeedback} onClose={() => setActiveFeedback(null)} />
    </div>
  );
}

function TicketSheet({ ticket, onClose }: { ticket: any | null; onClose: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);

  const messagesQuery = useQuery({
    queryKey: ["ticket-messages", ticket?.id],
    enabled: !!ticket?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from("support_ticket_messages").select("*").eq("ticket_id", ticket.id).order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
  });

  const updateStatus = useMutation({
    mutationFn: async (status: string) => {
      const { error } = await supabase.from("support_tickets").update({ status }).eq("id", ticket.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["super-support-tickets"] });
      toast({ title: "Status atualizado" });
    },
  });

  const sendReply = async () => {
    if (!reply.trim() || !user) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("support_ticket_messages").insert({
        ticket_id: ticket.id,
        author_id: user.id,
        author_role: "super_admin",
        message: reply.trim(),
      });
      if (error) throw error;
      setReply("");
      qc.invalidateQueries({ queryKey: ["ticket-messages", ticket.id] });
      toast({ title: "Resposta enviada" });
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={!!ticket} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        {ticket && (
          <>
            <SheetHeader>
              <SheetTitle>{ticket.subject}</SheetTitle>
              <SheetDescription>{ticket.restaurants?.name || "—"} · {ticket.category} · {ticket.priority}</SheetDescription>
            </SheetHeader>

            <div className="mt-4 space-y-4">
              <div>
                <label className="text-xs text-muted-foreground">Status</label>
                <Select value={ticket.status} onValueChange={(v) => updateStatus.mutate(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Aberto</SelectItem>
                    <SelectItem value="in_progress">Em andamento</SelectItem>
                    <SelectItem value="resolved">Resolvido</SelectItem>
                    <SelectItem value="closed">Fechado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="rounded-md border border-border bg-muted/30 p-3 text-sm">
                <p className="text-xs text-muted-foreground mb-1">Mensagem original</p>
                <p className="whitespace-pre-wrap">{ticket.message}</p>
              </div>

              <div className="space-y-2">
                <p className="text-xs uppercase tracking-wide text-muted-foreground flex items-center gap-1"><MessageSquare className="h-3 w-3" /> Conversa</p>
                {messagesQuery.data?.map((m: any) => (
                  <div key={m.id} className={"rounded-md p-3 text-sm " + (m.author_role === "super_admin" ? "bg-primary/10 ml-6" : "bg-muted/40 mr-6")}>
                    <p className="text-[11px] text-muted-foreground mb-1">{m.author_role === "super_admin" ? "Suporte" : "Restaurante"} · {new Date(m.created_at).toLocaleString("pt-BR")}</p>
                    <p className="whitespace-pre-wrap">{m.message}</p>
                  </div>
                ))}
                {!messagesQuery.data?.length && <p className="text-xs text-muted-foreground">Sem respostas ainda.</p>}
              </div>

              <div className="space-y-2">
                <Textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={4} placeholder="Escreva uma resposta para o restaurante..." />
                <Button onClick={sendReply} disabled={saving || !reply.trim()} className="w-full">
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Enviar resposta
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function FeedbackSheet({ feedback, onClose }: { feedback: any | null; onClose: () => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("new");
  const [saving, setSaving] = useState(false);

  useMemo(() => {
    if (feedback) {
      setNotes(feedback.super_admin_notes || "");
      setStatus(feedback.status);
    }
  }, [feedback?.id]);

  const save = async () => {
    if (!feedback) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("platform_feedback").update({ status, super_admin_notes: notes }).eq("id", feedback.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["super-platform-feedback"] });
      toast({ title: "Salvo" });
      onClose();
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={!!feedback} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
        {feedback && (
          <>
            <SheetHeader>
              <SheetTitle>Feedback · {feedback.type}</SheetTitle>
              <SheetDescription>{feedback.restaurants?.name || "—"}</SheetDescription>
            </SheetHeader>

            <div className="mt-4 space-y-4">
              <div className="rounded-md border border-border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{feedback.message || "—"}</div>

              <div>
                <label className="text-xs text-muted-foreground">Status</label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">Novo</SelectItem>
                    <SelectItem value="reviewed">Analisado</SelectItem>
                    <SelectItem value="planned">Planejado</SelectItem>
                    <SelectItem value="done">Concluído</SelectItem>
                    <SelectItem value="dismissed">Descartado</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="text-xs text-muted-foreground">Notas internas</label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder="Anotações internas do time..." />
              </div>

              <Button onClick={save} disabled={saving} className="w-full">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}