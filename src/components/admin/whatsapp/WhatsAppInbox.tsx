import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format, formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import {
  MessageCircle, Search, Send, User, ArrowLeft, ExternalLink, Loader2, Paperclip, X as XIcon,
} from "lucide-react";
import { MessageBubble, MessageBubbleData } from "./MessageBubble";
import { uploadWhatsAppImage } from "@/lib/whatsapp-media-upload";

interface Props {
  restaurantId: string;
}

interface Message {
  id: string;
  customer_phone: string;
  customer_name: string | null;
  direction: string;
  message_text: string;
  message_type: string;
  source_id: string | null;
  status: string;
  read_at: string | null;
  created_at: string;
  media_url: string | null;
  media_type: string | null;
}

interface LogRow {
  id: string;
  delivered_at: string | null;
  read_at: string | null;
  failed_at: string | null;
  error_message: string | null;
  status: string;
}

interface Conversation {
  phone: string;
  name: string;
  lastMessage: string;
  lastMessageAt: string;
  lastDirection: string;
  unreadCount: number;
  messageCount: number;
}

function formatRelative(date: string) {
  try {
    const d = new Date(date);
    const diffMs = Date.now() - d.getTime();
    if (diffMs < 1000 * 60) return "agora";
    if (diffMs < 1000 * 60 * 60 * 24) return formatDistanceToNowStrict(d, { locale: ptBR, addSuffix: false });
    if (diffMs < 1000 * 60 * 60 * 48) return "ontem";
    return format(d, "dd/MM");
  } catch {
    return "";
  }
}

export function WhatsAppInbox({ restaurantId }: Props) {
  const [search, setSearch] = useState("");
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [newMessage, setNewMessage] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [attachment, setAttachment] = useState<{ url: string; mimeType: string; previewUrl: string } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSoundRef = useRef<number>(0);
  const qc = useQueryClient();
  const { canSendMessages, connectionStatusLoading } = useWhatsAppIntegration();

  // Notification sound
  useEffect(() => {
    const audio = new Audio("data:audio/wav;base64,UklGRlgBAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YTQBAABkAKgA3AAOATgBWAFwAX4BhAGAAXQBYAFEASAB9gDGAJIAWgAgAOb/rP9y/zr/Bv/W/qz+iv5u/lr+Tv5K/k7+Wv5u/or+rP7W/gb/Ov9y/6z/5v8gAFoAkgDGAPYBIAFEAWABdAGAAYQBfgFwAVgBOAEOAdwAqABk");
    audio.volume = 0.4;
    audioRef.current = audio;
  }, []);

  const messagesQuery = useQuery({
    queryKey: ["whatsapp-inbox-messages", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_messages")
        .select("id, customer_phone, customer_name, direction, message_text, message_type, source_id, status, read_at, created_at, media_url, media_type")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      return (data || []) as Message[];
    },
    staleTime: 1000 * 30,
  });

  const messages = messagesQuery.data || [];

  // Logs map by source_id (for delivery indicators on outbound bubbles)
  const logsByIdQuery = useQuery({
    queryKey: ["whatsapp-inbox-logs", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("whatsapp_messages_log")
        .select("id, delivered_at, read_at, failed_at, error_message, status")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      const map = new Map<string, LogRow>();
      for (const row of data || []) map.set(row.id, row as LogRow);
      return map;
    },
    staleTime: 1000 * 30,
  });

  const logsById = logsByIdQuery.data || new Map<string, LogRow>();

  // Realtime
  const selectedPhoneRef = useRef<string | null>(selectedPhone);
  useEffect(() => { selectedPhoneRef.current = selectedPhone; }, [selectedPhone]);

  useEffect(() => {
    if (!restaurantId) return;
    const channel = supabase
      .channel(`whatsapp-inbox-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "customer_messages",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        (payload) => {
          qc.invalidateQueries({ queryKey: ["whatsapp-inbox-messages", restaurantId] });
          const newMsg = payload.new as Message;
          if (newMsg.direction === "inbound" && newMsg.customer_phone !== selectedPhoneRef.current) {
            const now = Date.now();
            if (now - lastSoundRef.current > 2000) {
              lastSoundRef.current = now;
              audioRef.current?.play().catch(() => {});
            }
            toast.message(`Nova mensagem de ${newMsg.customer_name || newMsg.customer_phone}`, {
              description: newMsg.message_text?.slice(0, 80),
              duration: 4000,
            });
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "customer_messages",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["whatsapp-inbox-messages", restaurantId] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurantId, qc]);

  // Build conversations
  const conversations = useMemo<Conversation[]>(() => {
    const map = new Map<string, Message[]>();
    for (const m of messages) {
      if (!map.has(m.customer_phone)) map.set(m.customer_phone, []);
      map.get(m.customer_phone)!.push(m);
    }
    return Array.from(map.entries())
      .map(([phone, msgs]) => {
        const latest = msgs[0]; // sorted desc
        const unread = msgs.filter((m) => m.direction === "inbound" && !m.read_at).length;
        const nameFromMsg = msgs.find((m) => m.customer_name)?.customer_name;
        return {
          phone,
          name: nameFromMsg || phone,
          lastMessage: latest.message_text,
          lastMessageAt: latest.created_at,
          lastDirection: latest.direction,
          unreadCount: unread,
          messageCount: msgs.length,
        };
      })
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }, [messages]);

  const filteredConversations = useMemo(() => {
    let list = conversations;
    if (filter === "unread") list = list.filter((c) => c.unreadCount > 0);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q));
    }
    return list;
  }, [conversations, search, filter]);

  const selectedMessages = useMemo(() => {
    if (!selectedPhone) return [];
    return messages.filter((m) => m.customer_phone === selectedPhone).slice().reverse();
  }, [messages, selectedPhone]);

  const totalUnread = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  const markRead = useCallback(async (phone: string) => {
    try {
      const { error } = await supabase.rpc("mark_conversation_read", {
        _restaurant_id: restaurantId,
        _phone: phone,
      });
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["whatsapp-inbox-messages", restaurantId] });
    } catch (err: any) {
      // silent fallback
      console.warn("mark_conversation_read failed", err?.message);
    }
  }, [restaurantId, qc]);

  const handleSelectConversation = useCallback((phone: string) => {
    setSelectedPhone(phone);
    markRead(phone);
  }, [markRead]);

  // Read ?phone= from URL on mount or when conversations load
  useEffect(() => {
    const phoneParam = searchParams.get("phone");
    if (phoneParam && !selectedPhone) {
      // Wait for messages to load, then either select existing or create empty
      if (conversations.length > 0 || messagesQuery.isFetched) {
        const normalized = phoneParam.replace(/\D/g, "");
        const match = conversations.find((c) => c.phone.replace(/\D/g, "").endsWith(normalized.slice(-8)));
        const target = match?.phone ?? phoneParam;
        setSelectedPhone(target);
        markRead(target);
      }
    }
  }, [searchParams, selectedPhone, conversations, messagesQuery.isFetched, markRead]);

  // Scroll to bottom when conversation changes
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedMessages.length, selectedPhone]);

  const handleSendMessage = async () => {
    if (!canSendMessages) {
      toast.error("Conecte o WhatsApp antes de enviar mensagens.");
      return;
    }
    if (!selectedPhone) return;
    if (!newMessage.trim() && !attachment) return;
    const customerName = conversations.find((c) => c.phone === selectedPhone)?.name || null;
    const text = newMessage;
    const media = attachment;
    setNewMessage("");
    setAttachment(null);
    setSending(true);
    try {
      await invokeWhatsAppSend({
        restaurant_id: restaurantId,
        to_phone: selectedPhone,
        customer_name: customerName,
        message: media ? undefined : text,
        image_url: media?.url ?? null,
        caption: media ? text || null : null,
        message_type: "manual",
      });
      qc.invalidateQueries({ queryKey: ["whatsapp-inbox-messages", restaurantId] });
      qc.invalidateQueries({ queryKey: ["whatsapp-inbox-logs", restaurantId] });
    } catch (error: any) {
      setNewMessage(text);
      setAttachment(media);
      toast.error(error instanceof Error ? error.message : "Erro ao enviar mensagem");
    } finally {
      setSending(false);
    }
  };

  const handleSelectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = "";
    if (!file) return;
    setUploadingMedia(true);
    try {
      const uploaded = await uploadWhatsAppImage(restaurantId, file);
      setAttachment({
        url: uploaded.url,
        mimeType: uploaded.mimeType,
        previewUrl: uploaded.url,
      });
    } catch (err: any) {
      toast.error(err?.message || "Falha ao enviar a imagem");
    } finally {
      setUploadingMedia(false);
    }
  };

  const groupedMessages = useMemo(() => {
    const groups: { date: string; label: string; messages: Message[] }[] = [];
    let currentDate = "";
    const today = format(new Date(), "yyyy-MM-dd");
    const yesterday = format(new Date(Date.now() - 86400000), "yyyy-MM-dd");
    for (const m of selectedMessages) {
      const date = format(new Date(m.created_at), "yyyy-MM-dd");
      if (date !== currentDate) {
        currentDate = date;
        const label = date === today ? "Hoje" : date === yesterday ? "Ontem" : format(new Date(m.created_at), "dd 'de' MMMM", { locale: ptBR });
        groups.push({ date, label, messages: [] });
      }
      groups[groups.length - 1].messages.push(m);
    }
    return groups;
  }, [selectedMessages]);

  const selectedConversation = conversations.find((c) => c.phone === selectedPhone);
  const isLoading = messagesQuery.isLoading;

  return (
    <div className="flex h-[calc(100vh-260px)] min-h-[560px] overflow-hidden rounded-lg border bg-background">
      {/* Conversation list */}
      <div className={cn(
        "flex w-full flex-col border-r md:w-80 lg:w-96 shrink-0",
        selectedPhone ? "hidden md:flex" : "flex",
      )}>
        <div className="border-b p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Conversas</h2>
            {totalUnread > 0 && (
              <Badge className="h-5 min-w-5 rounded-full px-1.5 text-[10px]">
                {totalUnread > 99 ? "99+" : totalUnread}
              </Badge>
            )}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nome ou telefone…"
              className="h-9 pl-9"
            />
          </div>
          <Select value={filter} onValueChange={(v) => setFilter(v as "all" | "unread")}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as conversas</SelectItem>
              <SelectItem value="unread">Apenas não lidas{totalUnread > 0 ? ` (${totalUnread})` : ""}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <ScrollArea className="flex-1">
          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-muted-foreground">
              {filter === "unread" ? "Nenhuma conversa não lida." : "Nenhuma conversa ainda."}
            </div>
          ) : filteredConversations.map((c) => {
            const isSelected = c.phone === selectedPhone;
            return (
              <button
                key={c.phone}
                type="button"
                onClick={() => handleSelectConversation(c.phone)}
                className={cn(
                  "flex w-full items-start gap-3 border-b px-3 py-3 text-left transition-colors",
                  isSelected ? "bg-primary/5" : "hover:bg-muted/50",
                )}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className={cn("truncate text-sm", c.unreadCount > 0 ? "font-semibold" : "font-medium")}>
                      {c.name}
                    </p>
                    <span className="shrink-0 text-[10px] text-muted-foreground">
                      {formatRelative(c.lastMessageAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <p className={cn("min-w-0 flex-1 truncate text-xs", c.unreadCount > 0 ? "font-medium text-foreground" : "text-muted-foreground")}>
                      {c.lastDirection === "outbound" ? "Você: " : ""}{c.lastMessage}
                    </p>
                    {c.unreadCount > 0 && (
                      <Badge className="h-5 min-w-5 rounded-full px-1.5 text-[10px]">
                        {c.unreadCount > 99 ? "99+" : c.unreadCount}
                      </Badge>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </ScrollArea>
      </div>

      {/* Chat panel */}
      <div className={cn("flex flex-1 flex-col", !selectedPhone ? "hidden md:flex" : "flex")}>
        {selectedPhone ? (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 border-b bg-muted/20 px-4 py-3">
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 md:hidden"
                onClick={() => setSelectedPhone(null)}
                aria-label="Voltar para a lista"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
                <User className="h-4 w-4 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{selectedConversation?.name || selectedPhone}</p>
                <p className="text-[11px] text-muted-foreground">{selectedPhone}</p>
              </div>
              <Button asChild size="sm" variant="ghost">
                <Link to={`/admin/crm?phone=${encodeURIComponent(selectedPhone)}`}>
                  <ExternalLink className="mr-1 h-4 w-4" /> Ver no CRM
                </Link>
              </Button>
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 px-4 py-4">
              <div className="space-y-4">
                {groupedMessages.map((group) => (
                  <div key={group.date}>
                    <div className="my-3 flex items-center justify-center">
                      <span className="rounded-full bg-muted px-3 py-1 text-[10px] text-muted-foreground">
                        {group.label}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {group.messages.map((m) => {
                        const log = m.source_id ? logsById.get(m.source_id) : null;
                        const data: MessageBubbleData = {
                          id: m.id,
                          direction: m.direction,
                          message_text: m.message_text,
                          message_type: m.message_type,
                          status: m.status,
                          created_at: m.created_at,
                          delivered_at: log?.delivered_at,
                          read_at: log?.read_at,
                          failed_at: log?.failed_at,
                          error_message: log?.error_message,
                          media_url: m.media_url,
                          media_type: m.media_type,
                        };
                        return <MessageBubble key={m.id} message={data} />;
                      })}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Composer */}
            <div className="space-y-2 border-t p-3">
              {attachment && (
                <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2">
                  <img
                    src={attachment.previewUrl}
                    alt="Anexo"
                    className="h-16 w-16 rounded object-cover"
                  />
                  <div className="flex-1 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">Imagem pronta para envio</p>
                    <p>Adicione uma legenda (opcional) e clique em enviar.</p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-7 w-7 shrink-0"
                    onClick={() => setAttachment(null)}
                    aria-label="Remover anexo"
                  >
                    <XIcon className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <div className="flex gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleSelectFile}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-10 w-10 shrink-0"
                  disabled={!canSendMessages || connectionStatusLoading || uploadingMedia || sending}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Anexar imagem"
                  title="Anexar imagem (JPG, PNG ou WEBP, até 5MB)"
                >
                  {uploadingMedia ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                </Button>
                <Textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  disabled={!canSendMessages || connectionStatusLoading}
                  placeholder={attachment ? "Adicione uma legenda (opcional)…" : "Digite uma mensagem…"}
                  className="max-h-[120px] min-h-[40px] resize-none text-sm"
                  rows={1}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                />
                <Button
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  disabled={(!newMessage.trim() && !attachment) || !canSendMessages || connectionStatusLoading || uploadingMedia || sending}
                  onClick={handleSendMessage}
                  aria-label="Enviar mensagem"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
              {!canSendMessages && (
                <p className="text-xs text-muted-foreground">
                  Envio bloqueado até a sessão Z-API ficar conectada.
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-muted-foreground">
            <MessageCircle className="h-16 w-16 text-muted-foreground/30" />
            <p className="mt-4 text-sm font-medium text-foreground">Selecione uma conversa</p>
            <p className="mt-1 max-w-md text-xs">
              Sua primeira conversa aparece aqui quando um cliente responder uma notificação automática ou quando você enviar uma mensagem manual a partir do CRM.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}