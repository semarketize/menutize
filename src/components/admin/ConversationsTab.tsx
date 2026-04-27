import { useState, useMemo, useRef, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { EmptyState } from "@/components/admin/EmptyState";
import { CRMCustomer } from "@/hooks/useCRM";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { invokeWhatsAppSend } from "@/lib/whatsapp-send";
import { uploadWhatsAppImage } from "@/lib/whatsapp-media-upload";
import {
  MessageCircle, Search, Send, Megaphone, Zap, Ticket, User,
  ArrowLeft, Eye, CalendarIcon, Filter, X, Paperclip, Loader2,
} from "lucide-react";

const typeIcons: Record<string, any> = {
  campaign: Megaphone,
  automation: Zap,
  coupon: Ticket,
  manual: MessageCircle,
  reply: MessageCircle,
};

const typeLabels: Record<string, string> = {
  campaign: "Campanha",
  automation: "Automação",
  coupon: "Cupom",
  manual: "Manual",
  reply: "Resposta",
};

const messageVariables = [
  { var: "{nome}", desc: "Nome" },
  { var: "{ultimo_produto}", desc: "Último produto" },
  { var: "{dias_ausente}", desc: "Dias ausente" },
  { var: "{ticket_medio}", desc: "Ticket médio" },
  { var: "{total_pedidos}", desc: "Nº pedidos" },
  { var: "{dia_preferido}", desc: "Dia preferido" },
];

interface Props {
  restaurantId: string;
  customers: CRMCustomer[];
  replaceVariables: (template: string, customer: CRMCustomer) => string;
  onUnreadChange?: (count: number) => void;
  embedded?: boolean;
  /**
   * Telefone (E.164 ou nacional) para pré-selecionar uma conversa no mount.
   * Útil quando a aba é aberta a partir de uma notificação ou deep-link
   * vindo de outra página (ex.: toast do WhatsAppNotificationContext).
   */
  initialPhone?: string | null;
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
  created_at: string;
  media_url?: string | null;
  media_type?: string | null;
}

interface Conversation {
  phone: string;
  name: string;
  lastMessage: string;
  lastMessageAt: string;
  messageCount: number;
  lastType: string;
}

export function ConversationsTab({ restaurantId, customers, replaceVariables, onUnreadChange, embedded = false, initialPhone = null }: Props) {
  const [search, setSearch] = useState("");
  const [selectedPhone, setSelectedPhone] = useState<string | null>(initialPhone);
  const [newMessage, setNewMessage] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [filterType, setFilterType] = useState<string>("all");
  const [dateFrom, setDateFrom] = useState<Date | undefined>();
  const [dateTo, setDateTo] = useState<Date | undefined>();
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const qc = useQueryClient();

  // Sincroniza pré-seleção quando o phone vindo do deep-link mudar.
  useEffect(() => {
    if (initialPhone) setSelectedPhone(initialPhone);
  }, [initialPhone]);
  const { canSendMessages, connectionStatusLoading } = useWhatsAppIntegration();

  // Initialize notification sound
  useEffect(() => {
    const audio = new Audio("data:audio/wav;base64,UklGRlgBAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YTQBAABkAKgA3AAOATgBWAFwAX4BhAGAAXQBYAFEASAB9gDGAJIAWgAgAOb/rP9y/zr/Bv/W/qz+iv5u/lr+Tv5K/k7+Wv5u/or+rP7W/gb/Ov9y/6z/5v8gAFoAkgDGAPYBIAFEAWABdAGAAYQBfgFwAVgBOAEOAdwAqABk");
    audio.volume = 0.5;
    audioRef.current = audio;
  }, []);

  const messagesQuery = useQuery({
    queryKey: ["crm-messages", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("customer_messages")
        .select("*")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false })
        .limit(1000);
      if (error) throw error;
      return (data || []) as Message[];
    },
    staleTime: 1000 * 60,
  });

  // Keep selectedPhone in a ref so realtime channel doesn't resubscribe
  // every time the admin opens a different conversation.
  const selectedPhoneRef = useRef<string | null>(selectedPhone);
  useEffect(() => { selectedPhoneRef.current = selectedPhone; }, [selectedPhone]);

  // Realtime subscription for new messages — single channel per restaurant.
  useEffect(() => {
    if (!restaurantId) return;

    const channel = supabase
      .channel(`messages-${restaurantId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "customer_messages",
          filter: `restaurant_id=eq.${restaurantId}`,
        },
        (payload) => {
          // Refresh messages
          qc.invalidateQueries({ queryKey: ["crm-messages"] });

          // Play notification sound
          audioRef.current?.play().catch(() => {});

          // Increment unread if message is not from the currently selected conversation
          const newMsg = payload.new as Message;
          if (newMsg.customer_phone !== selectedPhoneRef.current) {
            setUnreadCount(prev => prev + 1);
          }

          toast.info(`Nova mensagem de ${newMsg.customer_name || newMsg.customer_phone}`, {
            duration: 4000,
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurantId, qc]);

  // Propagate unread count to parent
  useEffect(() => {
    onUnreadChange?.(unreadCount);
  }, [unreadCount, onUnreadChange]);

  // Clear unread when selecting a conversation
  const handleSelectConversation = (phone: string) => {
    setSelectedPhone(phone);
    setUnreadCount(0);
  };

  const messages = messagesQuery.data || [];

  // Group messages into conversations
  const conversations = useMemo<Conversation[]>(() => {
    const map = new Map<string, Message[]>();
    for (const m of messages) {
      if (!map.has(m.customer_phone)) map.set(m.customer_phone, []);
      map.get(m.customer_phone)!.push(m);
    }
    return Array.from(map.entries())
      .map(([phone, msgs]) => {
        const latest = msgs[0]; // already sorted desc
        return {
          phone,
          name: latest.customer_name || customers.find(c => c.phone === phone)?.name || phone,
          lastMessage: latest.message_text,
          lastMessageAt: latest.created_at,
          messageCount: msgs.length,
          lastType: latest.message_type,
        };
      })
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }, [messages, customers]);

  // Filter messages by type and period before grouping into conversations
  const filteredMessages = useMemo(() => {
    let filtered = messages;
    if (filterType !== "all") {
      filtered = filtered.filter(m => m.message_type === filterType);
    }
    if (dateFrom) {
      const from = new Date(dateFrom);
      from.setHours(0, 0, 0, 0);
      filtered = filtered.filter(m => new Date(m.created_at) >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999);
      filtered = filtered.filter(m => new Date(m.created_at) <= to);
    }
    return filtered;
  }, [messages, filterType, dateFrom, dateTo]);

  // Re-derive conversations from filtered messages
  const filteredConvos = useMemo<Conversation[]>(() => {
    const map = new Map<string, Message[]>();
    for (const m of filteredMessages) {
      if (!map.has(m.customer_phone)) map.set(m.customer_phone, []);
      map.get(m.customer_phone)!.push(m);
    }
    return Array.from(map.entries())
      .map(([phone, msgs]) => {
        const latest = msgs[0];
        return {
          phone,
          name: latest.customer_name || customers.find(c => c.phone === phone)?.name || phone,
          lastMessage: latest.message_text,
          lastMessageAt: latest.created_at,
          messageCount: msgs.length,
          lastType: latest.message_type,
        };
      })
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }, [filteredMessages, customers]);

  const filteredConversations = useMemo(() => {
    if (!search.trim()) return filteredConvos;
    const q = search.toLowerCase();
    return filteredConvos.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q));
  }, [filteredConvos, search]);

  const selectedMessages = useMemo(() => {
    if (!selectedPhone) return [];
    return messages.filter(m => m.customer_phone === selectedPhone).reverse(); // chronological
  }, [messages, selectedPhone]);

  const selectedCustomer = customers.find(c => c.phone === selectedPhone);

  // Scroll to bottom when messages change
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedMessages.length]);

  const handleSendMessage = async () => {
    if (!canSendMessages) {
      toast.error("Conecte a Z-API para liberar o envio manual.");
      return;
    }
    if (!selectedPhone) return;
    if (!newMessage.trim() && !attachedImage) return;
    const customer = customers.find(c => c.phone === selectedPhone);
    const resolvedMsg = newMessage.trim()
      ? (customer ? replaceVariables(newMessage, customer) : newMessage)
      : "";

    try {
      if (attachedImage) {
        await invokeWhatsAppSend({
          restaurant_id: restaurantId,
          to_phone: selectedPhone,
          customer_name: customer?.name || null,
          image_url: attachedImage,
          caption: resolvedMsg || null,
          message_type: "manual",
        });
      } else {
        await invokeWhatsAppSend({
          restaurant_id: restaurantId,
          to_phone: selectedPhone,
          customer_name: customer?.name || null,
          message: resolvedMsg,
          message_type: "manual",
        });
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Erro ao enviar mensagem");
      return;
    }

    qc.invalidateQueries({ queryKey: ["crm-messages"] });
    setNewMessage("");
    setAttachedImage(null);
    toast.success("Mensagem enviada");
  };

  // Group messages by date
  const groupedMessages = useMemo(() => {
    const groups: { date: string; messages: Message[] }[] = [];
    let currentDate = "";
    for (const m of selectedMessages) {
      const date = format(new Date(m.created_at), "dd/MM/yyyy");
      if (date !== currentDate) {
        currentDate = date;
        groups.push({ date, messages: [] });
      }
      groups[groups.length - 1].messages.push(m);
    }
    return groups;
  }, [selectedMessages]);

  const previewMessage = selectedCustomer
    ? replaceVariables(newMessage, selectedCustomer)
    : newMessage;

  if (conversations.length === 0 && !messagesQuery.isLoading) {
    return (
      <EmptyState
        icon={<MessageCircle className="h-10 w-10" />}
        title="Nenhuma conversa ainda"
        description="As conversas aparecerão aqui quando você enviar mensagens via campanhas, automações ou perfil do cliente."
      />
    );
  }

  return (
    <div className={cn(
      "flex min-h-[500px] overflow-hidden rounded-lg border bg-background",
      embedded ? "h-[680px]" : "h-[calc(100vh-280px)]",
    )}>
      {/* Conversation List */}
      <div className={`w-full md:w-80 lg:w-96 border-r flex flex-col shrink-0 ${selectedPhone ? "hidden md:flex" : "flex"}`}>
        <div className="p-3 border-b space-y-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar conversa..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          {/* Filters */}
          <div className="flex gap-2">
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="h-8 text-xs flex-1">
                <Filter className="h-3 w-3 mr-1" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="campaign">Campanha</SelectItem>
                <SelectItem value="automation">Automação</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="coupon">Cupom</SelectItem>
                <SelectItem value="reply">Resposta</SelectItem>
              </SelectContent>
            </Select>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1", dateFrom && "border-primary text-primary")}>
                  <CalendarIcon className="h-3 w-3" />
                  {dateFrom ? format(dateFrom, "dd/MM") : "De"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateFrom}
                  onSelect={setDateFrom}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                  locale={ptBR}
                />
              </PopoverContent>
            </Popover>

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="sm" className={cn("h-8 text-xs gap-1", dateTo && "border-primary text-primary")}>
                  <CalendarIcon className="h-3 w-3" />
                  {dateTo ? format(dateTo, "dd/MM") : "Até"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dateTo}
                  onSelect={setDateTo}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                  locale={ptBR}
                />
              </PopoverContent>
            </Popover>

            {(filterType !== "all" || dateFrom || dateTo) && (
              <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => { setFilterType("all"); setDateFrom(undefined); setDateTo(undefined); }}>
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
        <ScrollArea className="flex-1">
          {filteredConversations.map(c => {
            const TypeIcon = typeIcons[c.lastType] || MessageCircle;
            const isSelected = c.phone === selectedPhone;
            return (
              <div
                key={c.phone}
                className={`flex items-start gap-3 p-3 cursor-pointer border-b transition-colors ${isSelected ? "bg-primary/5" : "hover:bg-muted/50"}`}
                onClick={() => handleSelectConversation(c.phone)}
              >
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <User className="h-5 w-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-sm truncate">{c.name}</p>
                    <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                      {format(new Date(c.lastMessageAt), "dd/MM HH:mm")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    <TypeIcon className="h-3 w-3 text-muted-foreground shrink-0" />
                    <p className="text-xs text-muted-foreground truncate">{c.lastMessage}</p>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge variant="secondary" className="text-[9px]">{c.messageCount} msg</Badge>
                    <Badge variant="outline" className="text-[9px]">{typeLabels[c.lastType] || c.lastType}</Badge>
                  </div>
                </div>
              </div>
            );
          })}
        </ScrollArea>
      </div>

      {/* Chat Panel */}
      <div className={`flex-1 flex flex-col ${!selectedPhone ? "hidden md:flex" : "flex"}`}>
        {selectedPhone ? (
          <>
            {/* Chat Header */}
            <div className="flex items-center gap-3 px-4 py-3 border-b bg-muted/20">
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8 md:hidden"
                onClick={() => setSelectedPhone(null)}
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                <User className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-medium text-sm">
                  {selectedCustomer?.name || selectedPhone}
                </p>
                <p className="text-[11px] text-muted-foreground">{selectedPhone}</p>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const phone = selectedPhone.replace(/\D/g, "");
                  const full = phone.startsWith("55") ? phone : `55${phone}`;
                  window.open(`https://wa.me/${full}`, "_blank");
                }}
              >
                <MessageCircle className="h-4 w-4 mr-1" /> WhatsApp
              </Button>
            </div>

            {/* Messages */}
            <ScrollArea className="flex-1 p-4">
              <div className="space-y-4">
                {groupedMessages.map(group => (
                  <div key={group.date}>
                    <div className="flex items-center justify-center my-3">
                      <span className="text-[10px] text-muted-foreground bg-muted px-3 py-1 rounded-full">
                        {group.date}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {group.messages.map(m => {
                        const TypeIcon = typeIcons[m.message_type] || MessageCircle;
                        const isOutbound = m.direction === "outbound";
                        const hasImage = !!m.media_url && (m.media_type === "image" || !m.media_type);
                        return (
                          <div
                            key={m.id}
                            className={`flex ${isOutbound ? "justify-end" : "justify-start"}`}
                          >
                            <div
                              className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
                                isOutbound
                                  ? "bg-primary text-primary-foreground rounded-br-md"
                                  : "bg-muted rounded-bl-md"
                              }`}
                            >
                              {hasImage && (
                                <a
                                  href={m.media_url!}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block mb-2"
                                >
                                  <img
                                    src={m.media_url!}
                                    alt="Imagem"
                                    className="rounded-lg max-w-full max-h-60 object-cover"
                                    loading="lazy"
                                  />
                                </a>
                              )}
                              {m.message_text && (
                                <p className="text-sm whitespace-pre-wrap">{m.message_text}</p>
                              )}
                              <div className={`flex items-center gap-1.5 mt-1 ${isOutbound ? "justify-end" : ""}`}>
                                <TypeIcon className={`h-3 w-3 ${isOutbound ? "text-primary-foreground/60" : "text-muted-foreground"}`} />
                                <span className={`text-[10px] ${isOutbound ? "text-primary-foreground/60" : "text-muted-foreground"}`}>
                                  {typeLabels[m.message_type] || m.message_type} • {format(new Date(m.created_at), "HH:mm")}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
            </ScrollArea>

            {/* Composer */}
            <div className="border-t p-3 space-y-2">
              {newMessage && previewMessage !== newMessage && (
                <div className="text-xs text-muted-foreground bg-muted/50 rounded-lg p-2 flex items-start gap-1">
                  <Eye className="h-3 w-3 mt-0.5 shrink-0" />
                  <span className="line-clamp-2">{previewMessage}</span>
                </div>
              )}
              {attachedImage && (
                <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2">
                  <img src={attachedImage} alt="Anexo" className="h-14 w-14 rounded object-cover" />
                  <div className="flex-1 text-xs text-muted-foreground">
                    <p className="font-medium text-foreground">Imagem anexada</p>
                    <p>O texto abaixo será enviado como legenda.</p>
                  </div>
                  <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => setAttachedImage(null)} aria-label="Remover imagem">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <div className="flex flex-wrap gap-1 mb-1">
                {messageVariables.map(v => (
                  <Badge
                    key={v.var}
                    variant="outline"
                    className="text-[9px] cursor-pointer hover:bg-primary/10"
                    onClick={() => setNewMessage(prev => prev + v.var)}
                  >
                    {v.var}
                  </Badge>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (e.target) e.target.value = "";
                    if (!file) return;
                    setUploadingImage(true);
                    try {
                      const uploaded = await uploadWhatsAppImage(restaurantId, file);
                      setAttachedImage(uploaded.url);
                    } catch (err: any) {
                      toast.error(err?.message || "Erro no upload da imagem");
                    } finally {
                      setUploadingImage(false);
                    }
                  }}
                />
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="h-10 w-10 shrink-0"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={!canSendMessages || uploadingImage || connectionStatusLoading}
                  aria-label="Anexar imagem"
                  title="Anexar imagem (JPG/PNG/WEBP até 5MB)"
                >
                  {uploadingImage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                </Button>
                <Textarea
                  value={newMessage}
                  onChange={e => setNewMessage(e.target.value)}
                  disabled={!canSendMessages || connectionStatusLoading}
                  placeholder={attachedImage ? "Adicione uma legenda (opcional)..." : "Digite uma mensagem..."}
                  className="min-h-[40px] max-h-[120px] text-sm resize-none"
                  rows={1}
                  onKeyDown={e => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                />
                <Button
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  disabled={(!newMessage.trim() && !attachedImage) || !canSendMessages || connectionStatusLoading}
                  onClick={handleSendMessage}
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              {!canSendMessages && (
                <p className="text-xs text-muted-foreground">Envio manual bloqueado até a integração Z-API ficar conectada.</p>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <div className="text-center space-y-2">
              <MessageCircle className="h-12 w-12 mx-auto text-muted-foreground/30" />
              <p className="text-sm">Selecione uma conversa</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
