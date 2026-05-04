import { useEffect, useRef, useState } from "react";
import { useAgentPresence, useLiveChatBoard, useLiveChatConversation } from "@/hooks/useSupportLiveChat";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Loader2, Send, Users, Clock, X, MessageCircle, Star, Paperclip } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { uploadSupportAttachment, validateSupportAttachment } from "@/lib/support-chat-uploads";
import { SupportAttachmentBubble } from "@/components/admin/SupportAttachmentBubble";

function formatElapsed(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function LiveChatBoard() {
  const { toast } = useToast();
  const { me, agents, status, setStatus } = useAgentPresence(true);
  const { queue, mine, claimNext, claimSession } = useLiveChatBoard(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const { messages, session, sendAgent, endChat } = useLiveChatConversation(activeId);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [tick, setTick] = useState(0);
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [endRating, setEndRating] = useState<number | null>(null);
  const [endComment, setEndComment] = useState("");
  const [endingChat, setEndingChat] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // tick to refresh elapsed timers
  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const handleClaim = async () => {
    try {
      const s: any = await claimNext();
      if (s?.id) setActiveId(s.id);
    } catch (e: any) {
      toast({ title: "Não foi possível atender", description: e.message, variant: "destructive" });
    }
  };

  const handleClaimSpecific = async (sessionId: string) => {
    if (status !== "online") {
      toast({ title: "Fique online para atender", variant: "destructive" });
      return;
    }
    setClaimingId(sessionId);
    try {
      const s: any = await claimSession(sessionId);
      if (s?.id) setActiveId(s.id);
      toast({ title: "Atendimento iniciado" });
    } catch (e: any) {
      toast({ title: "Não foi possível atender", description: e.message, variant: "destructive" });
    } finally {
      setClaimingId(null);
    }
  };

  const send = async () => {
    if (!input.trim() || sending) return;
    setSending(true);
    try {
      await sendAgent(input);
      setInput("");
    } catch (e: any) {
      toast({ title: "Erro ao enviar", description: e.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || !activeId) return;
    const err = validateSupportAttachment(file);
    if (err) {
      toast({ title: "Arquivo inválido", description: err, variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const att = await uploadSupportAttachment(activeId, file);
      await sendAgent("", att);
    } catch (e: any) {
      toast({ title: "Erro no upload", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const openEndDialog = () => {
    setEndRating(null);
    setEndComment("");
    setEndDialogOpen(true);
  };

  const confirmEnd = async () => {
    setEndingChat(true);
    try {
      await endChat(endRating ?? undefined, endComment.trim() || undefined);
      setActiveId(null);
      setEndDialogOpen(false);
      toast({ title: "Atendimento encerrado" });
    } catch (e: any) {
      toast({ title: "Erro", description: e.message, variant: "destructive" });
    } finally {
      setEndingChat(false);
    }
  };

  const onlineAgents = agents.filter((a) => a.status === "online");

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border bg-card">
            <span className={cn("h-2 w-2 rounded-full", status === "online" ? "bg-success" : status === "away" ? "bg-warning" : "bg-muted-foreground")} />
            <span className="text-sm font-medium">{status === "online" ? "Online" : status === "away" ? "Ausente" : "Offline"}</span>
            <Switch
              checked={status === "online"}
              onCheckedChange={(v) => setStatus(v ? "online" : "away")}
              className="ml-2"
            />
          </div>
          <Badge variant="outline" className="gap-1"><Users className="h-3 w-3" />{onlineAgents.length} online</Badge>
          <Badge variant="outline" className="gap-1"><MessageCircle className="h-3 w-3" />{queue.length} na fila</Badge>
          <Badge variant="outline" className="gap-1"><Clock className="h-3 w-3" />{mine.length} ativas</Badge>
        </div>
        <Button size="sm" onClick={handleClaim} disabled={!queue.length || status !== "online"}>
          Atender próximo
        </Button>
      </div>

      <div className="grid grid-cols-12 gap-4 min-h-[600px]">
        {/* Queue + mine */}
        <Card className="col-span-12 md:col-span-3 flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Fila ({queue.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 overflow-y-auto flex-1">
            {queue.length === 0 && <p className="text-xs text-muted-foreground">Nenhum chat aguardando.</p>}
            {queue.map((s) => (
              <div
                key={s.id}
                className={cn(
                  "w-full rounded-md border p-2 transition-colors",
                  activeId === s.id ? "bg-accent" : "hover:bg-accent"
                )}
              >
                <button onClick={() => setActiveId(s.id)} className="w-full text-left">
                  <p className="text-sm font-medium truncate">{s.restaurants?.name || "—"}</p>
                  <p className="text-xs text-muted-foreground truncate">{s.subject || "Sem assunto"}</p>
                  <p className="text-[10px] text-warning mt-1">esperando há {formatElapsed(s.started_at)}</p>
                </button>
                <Button
                  size="sm"
                  className="w-full mt-2 h-7 text-xs"
                  disabled={claimingId === s.id || status !== "online"}
                  onClick={() => handleClaimSpecific(s.id)}
                >
                  {claimingId === s.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Atender agora"}
                </Button>
              </div>
            ))}

            <div className="border-t pt-3 mt-3">
              <p className="text-xs font-semibold text-muted-foreground mb-2">Minhas conversas ({mine.length})</p>
              {mine.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma ativa.</p>}
              {mine.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setActiveId(s.id)}
                  className={cn("w-full text-left rounded-md border p-2 hover:bg-accent transition-colors mb-2", activeId === s.id && "bg-accent")}
                >
                  <p className="text-sm font-medium truncate">{s.restaurants?.name || "—"}</p>
                  <p className="text-[10px] text-muted-foreground mt-1">há {formatElapsed(s.assigned_at || s.started_at)}</p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Conversation */}
        <Card className="col-span-12 md:col-span-6 flex flex-col">
          {session ? (
            <>
              <CardHeader className="pb-2 border-b">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm">{session.restaurants?.name || "—"}</CardTitle>
                    <CardDescription className="text-xs">{session.subject || "Sem assunto"} · status {session.status}</CardDescription>
                  </div>
                  <Button size="sm" variant="outline" onClick={openEndDialog}>
                    <X className="h-3 w-3 mr-1" /> Encerrar
                  </Button>
                </div>
              </CardHeader>
              <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/30">
                {messages.map((m) => (
                  <div key={m.id} className={cn("flex", m.author_role === "agent" ? "justify-end" : "justify-start")}>
                    {m.author_role === "system" ? (
                      <div className="w-full text-center">
                        <Badge variant="outline" className="text-[10px]">{m.message}</Badge>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "max-w-[75%] rounded-2xl px-3 py-2 text-sm",
                          m.author_role === "agent" ? "bg-primary text-primary-foreground" : "bg-card border"
                        )}
                      >
                        {m.attachment_url ? (
                          <div className="mb-1">
                            <SupportAttachmentBubble
                              url={m.attachment_url}
                              type={m.attachment_type}
                              name={m.attachment_name}
                              size={m.attachment_size}
                            />
                          </div>
                        ) : null}
                        {m.message && !m.message.startsWith("📎 ") ? (
                          <p className="whitespace-pre-wrap break-words">{m.message}</p>
                        ) : null}
                        <p className={cn("text-[10px] mt-1 opacity-70")}>{formatTime(m.created_at)}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {session.status === "active" && session.assigned_agent_id && (
                <div className="border-t p-3 flex gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                  <Button
                    size="icon"
                    variant="outline"
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading || sending}
                    aria-label="Anexar arquivo"
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                  </Button>
                  <Input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Digite uma resposta…"
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                  />
                  <Button size="icon" onClick={send} disabled={sending || !input.trim()}>
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </Button>
                </div>
              )}
              {session.status === "waiting" && (
                <div className="border-t p-3 flex flex-col items-center gap-2 bg-muted/40">
                  <p className="text-xs text-muted-foreground text-center">
                    Esta conversa ainda está na fila. Assuma para começar a responder.
                  </p>
                  <Button
                    size="sm"
                    onClick={() => handleClaimSpecific(session.id)}
                    disabled={claimingId === session.id || status !== "online"}
                  >
                    {claimingId === session.id ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                    Atender agora
                  </Button>
                </div>
              )}
            </>
          ) : (
            <CardContent className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
              Selecione uma conversa ou clique em "Atender próximo".
            </CardContent>
          )}
        </Card>

        {/* Agents */}
        <Card className="col-span-12 md:col-span-3 flex flex-col">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Atendentes</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 overflow-y-auto flex-1">
            {agents.length === 0 && <p className="text-xs text-muted-foreground">Ninguém ativo.</p>}
            {agents.map((a) => (
              <div key={a.agent_id} className="flex items-center gap-2 text-sm border rounded-md p-2">
                <span className={cn("h-2 w-2 rounded-full", a.status === "online" ? "bg-success" : a.status === "away" ? "bg-warning" : "bg-muted-foreground")} />
                <span className="flex-1 truncate">{a.display_name || a.agent_id.slice(0, 8)}</span>
                <Badge variant="outline" className="text-[10px]">{a.active_chats_count}/{a.max_concurrent_chats}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <div className="hidden">{tick}</div>

      <Dialog open={endDialogOpen} onOpenChange={(o) => !endingChat && setEndDialogOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Encerrar atendimento</DialogTitle>
            <DialogDescription>
              Avalie internamente este atendimento (visível apenas no painel Super Admin).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <p className="text-xs text-muted-foreground mb-2">Qualidade do atendimento</p>
              <div className="flex justify-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEndRating(n)}
                    className="p-1"
                    aria-label={`${n} estrelas`}
                  >
                    <Star
                      className={cn(
                        "h-7 w-7 transition-colors",
                        endRating && n <= endRating
                          ? "fill-warning text-warning"
                          : "text-muted-foreground"
                      )}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Observação interna (opcional)</label>
              <Textarea
                value={endComment}
                onChange={(e) => setEndComment(e.target.value)}
                rows={3}
                placeholder="O que aconteceu, próximos passos, etc."
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEndDialogOpen(false)} disabled={endingChat}>
              Cancelar
            </Button>
            <Button onClick={confirmEnd} disabled={endingChat}>
              {endingChat && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              Encerrar atendimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}