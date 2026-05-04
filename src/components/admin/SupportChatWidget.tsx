import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, Users, Clock, X, Star, Minus, Paperclip } from "lucide-react";
import { useSupportChat, useSupportAgentsAvailability } from "@/hooks/useSupportChat";
import { cn } from "@/lib/utils";
import { uploadSupportAttachment, validateSupportAttachment } from "@/lib/support-chat-uploads";
import { SupportAttachmentBubble } from "@/components/admin/SupportAttachmentBubble";
import { useToast } from "@/hooks/use-toast";

function formatWait(seconds: number) {
  if (!seconds || seconds < 60) return "menos de 1 min";
  return `~${Math.round(seconds / 60)} min`;
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

export function SupportChatWidget({ open, onOpenChange }: Props) {
  const { session, messages, queueStatus, agentName, loading, startChat, sendMessage, endChat } =
    useSupportChat(open);
  const availability = useSupportAgentsAvailability(open);
  const { toast } = useToast();
  const [input, setInput] = useState("");
  const [subject, setSubject] = useState("");
  const [showRating, setShowRating] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [ratingComment, setRatingComment] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const send = async () => {
    if (!input.trim() || sending) return;
    setSending(true);
    try {
      await sendMessage(input);
      setInput("");
    } finally {
      setSending(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || !session) return;
    const err = validateSupportAttachment(file);
    if (err) {
      toast({ title: "Arquivo inválido", description: err, variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const att = await uploadSupportAttachment(session.id, file);
      await sendMessage("", att);
    } catch (e: any) {
      toast({ title: "Erro no upload", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleEnd = async () => {
    if (!rating) {
      setShowRating(true);
      return;
    }
    await endChat(rating, ratingComment);
    setShowRating(false);
    setRating(null);
    setRatingComment("");
    onOpenChange(false);
  };

  if (!open) return null;

  const agentsOnline = availability?.agents_online ?? 0;
  const avgWait = availability?.avg_wait_seconds ?? 0;

  return (
    <div
      className={cn(
        "fixed z-50 bg-card border border-border shadow-2xl flex flex-col overflow-hidden",
        "animate-in fade-in slide-in-from-bottom-4 duration-200",
        "inset-0 sm:inset-auto sm:bottom-24 sm:right-4 md:bottom-24 md:right-6",
        "sm:w-[380px] sm:h-[560px] sm:max-h-[calc(100vh-7rem)] sm:rounded-2xl"
      )}
      role="dialog"
      aria-label="Chat de suporte ao vivo"
    >
      <div className="border-b px-4 py-3 bg-primary text-primary-foreground flex items-center justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <span className={cn("h-2 w-2 rounded-full", agentsOnline > 0 ? "bg-success" : "bg-muted-foreground")} />
            Suporte ao vivo
          </h2>
          <p className="text-xs text-primary-foreground/80 mt-0.5 truncate">
            {session?.status === "active"
              ? `Conversando com ${agentName || "atendente"}`
              : agentsOnline > 0
              ? `${agentsOnline} atendente${agentsOnline > 1 ? "s" : ""} online`
              : "Atendentes offline — deixe sua mensagem"}
          </p>
        </div>
        <button
          onClick={() => onOpenChange(false)}
          aria-label="Minimizar chat"
          className="h-8 w-8 rounded-full hover:bg-primary-foreground/10 flex items-center justify-center shrink-0"
        >
          <Minus className="h-4 w-4" />
        </button>
      </div>

      {!session ? (
        <div className="flex-1 flex flex-col p-4 gap-3">
          <p className="text-sm text-muted-foreground">
            Inicie uma conversa com nosso time de suporte. Respondemos em tempo real.
          </p>
          <Input
            placeholder="Sobre o que você precisa de ajuda? (opcional)"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={120}
          />
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {agentsOnline} online</span>
            {avgWait > 0 && (
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> espera {formatWait(avgWait)}</span>
            )}
          </div>
          <Button onClick={() => startChat(subject)} disabled={loading} className="mt-2">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Iniciar conversa"}
          </Button>
        </div>
      ) : (
        <>
          {session.status === "waiting" && (
            <div className="bg-warning/10 border-b border-warning/30 px-4 py-2.5 text-xs text-warning-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3 w-3 animate-spin" />
                Aguardando atendente
                {queueStatus?.position ? ` — posição ${queueStatus.position} na fila` : ""}
              </span>
              {queueStatus?.avg_wait_seconds ? (
                <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {formatWait(queueStatus.avg_wait_seconds)}</span>
              ) : null}
            </div>
          )}

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/30">
            {messages.map((m) => (
              <div key={m.id} className={cn("flex", m.author_role === "admin" ? "justify-end" : "justify-start")}>
                {m.author_role === "system" ? (
                  <div className="w-full text-center">
                    <Badge variant="outline" className="text-[10px]">{m.message}</Badge>
                  </div>
                ) : (
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-3 py-2 text-sm",
                      m.author_role === "admin"
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : "bg-card border rounded-bl-sm"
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
                    <p className={cn("text-[10px] mt-1 opacity-70", m.author_role === "admin" ? "text-primary-foreground" : "text-muted-foreground")}>
                      {formatTime(m.created_at)}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>

          {showRating ? (
            <div className="border-t p-4 space-y-3 bg-card">
              <p className="text-sm font-medium">Como foi seu atendimento?</p>
              <div className="flex justify-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setRating(n)} className="p-1">
                    <Star className={cn("h-7 w-7", rating && n <= rating ? "fill-warning text-warning" : "text-muted-foreground")} />
                  </button>
                ))}
              </div>
              <Input placeholder="Comentário (opcional)" value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} />
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => { setShowRating(false); }}>Voltar</Button>
                <Button className="flex-1" onClick={handleEnd} disabled={!rating}>Encerrar</Button>
              </div>
            </div>
          ) : (
            <div className="border-t p-3 bg-card space-y-2">
              <div className="flex gap-2">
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
                  placeholder="Digite sua mensagem…"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
                  disabled={sending}
                />
                <Button size="icon" onClick={send} disabled={sending || !input.trim()}>
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              <button onClick={handleEnd} className="text-xs text-muted-foreground hover:text-destructive flex items-center gap-1">
                <X className="h-3 w-3" /> Encerrar atendimento
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
