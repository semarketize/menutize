import { useState } from "react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MessageCircle, Send, ShoppingBag, Star, Trophy, TrendingUp, Tag, StickyNote, Megaphone, Ticket, X, Plus, Loader2, Calendar, Clock, CreditCard, Repeat, MapPin, Eye } from "lucide-react";
import { CRMCustomer, CustomerBehavior } from "@/hooks/useCRM";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusConfig = {
  new: { label: "Novo", class: "bg-blue-500/10 text-blue-700 border-blue-200" },
  active: { label: "Ativo", class: "bg-emerald-500/10 text-emerald-700 border-emerald-200" },
  inactive: { label: "Inativo", class: "bg-red-500/10 text-red-700 border-red-200" },
};

const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa", counter: "Balcão",
};

const suggestedTags = ["VIP", "Corporativo", "Alergia", "Vegano", "Reclamou", "Influenciador", "Aniversariante"];

const messageVariables = [
  { var: "{nome}", desc: "Nome do cliente" },
  { var: "{ultimo_produto}", desc: "Último produto pedido" },
  { var: "{dias_ausente}", desc: "Dias sem comprar" },
  { var: "{ticket_medio}", desc: "Ticket médio" },
  { var: "{total_pedidos}", desc: "Total de pedidos" },
  { var: "{dia_preferido}", desc: "Dia preferido" },
];

interface Props {
  customer: CRMCustomer | null;
  open: boolean;
  onClose: () => void;
  reviews: { rating: number; comment: string | null; created_at: string }[];
  loyalty: { orders_count: number; last_reward_at: string | null } | null;
  orders: any[];
  restaurantPhone?: string;
  campaignLogs?: any[];
  customerNotes?: { tags: string[]; notes: string | null } | null;
  onSaveNotes?: (phone: string, tags: string[], notes: string) => Promise<void>;
  restaurantId?: string;
  behavior?: CustomerBehavior;
  activeCoupons?: any[];
  replaceVariables?: (template: string, customer: CRMCustomer) => string;
  logMessage?: (params: { phone: string; name: string | null; text: string; type: string; sourceId?: string }) => Promise<void>;
}

export function CustomerProfile({ customer, open, onClose, reviews, loyalty, orders, restaurantPhone, campaignLogs = [], customerNotes, onSaveNotes, restaurantId, behavior, activeCoupons = [], replaceVariables, logMessage }: Props) {
  const [newTag, setNewTag] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [tagsLoaded, setTagsLoaded] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  // Coupon dialog state
  const [showCouponDialog, setShowCouponDialog] = useState(false);
  const [couponMode, setCouponMode] = useState<"new" | "existing">("new");
  const [couponType, setCouponType] = useState("percentage");
  const [couponValue, setCouponValue] = useState("10");
  const [couponDays, setCouponDays] = useState("7");
  const [couponMaxUses, setCouponMaxUses] = useState("1");
  const [couponMinOrder, setCouponMinOrder] = useState("");
  const [selectedCouponId, setSelectedCouponId] = useState("");
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  // Message dialog state
  const [showMessageDialog, setShowMessageDialog] = useState(false);
  const [messageTemplate, setMessageTemplate] = useState("");

  // Sync state when customer changes
  if (customer && !tagsLoaded) {
    setTags(customerNotes?.tags || []);
    setNotes(customerNotes?.notes || "");
    setTagsLoaded(true);
  }
  if (!open && tagsLoaded) {
    setTagsLoaded(false);
  }

  if (!customer) return null;

  const sc = statusConfig[customer.status];

  const sendWhatsApp = (message: string) => {
    const phone = customer.phone.replace(/\D/g, "");
    const fullPhone = phone.startsWith("55") ? phone : `55${phone}`;
    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`, "_blank");
  };

  const addTag = () => {
    const t = newTag.trim();
    if (t && !tags.includes(t)) {
      setTags([...tags, t]);
      setNewTag("");
    }
  };

  const addSuggestedTag = (t: string) => {
    if (!tags.includes(t)) setTags([...tags, t]);
  };

  const removeTag = (t: string) => setTags(tags.filter(x => x !== t));

  const handleSaveNotes = async () => {
    if (!onSaveNotes) return;
    setSavingNotes(true);
    try {
      await onSaveNotes(customer.phone, tags, notes);
      toast.success("Notas salvas com sucesso");
    } catch {
      toast.error("Erro ao salvar notas");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSendCoupon = async () => {
    if (!restaurantId) return;
    setCreatingCoupon(true);
    try {
      if (couponMode === "existing") {
        const coupon = activeCoupons.find((c: any) => c.id === selectedCouponId);
        if (!coupon) { toast.error("Selecione um cupom"); setCreatingCoupon(false); return; }
        const discountLabel = coupon.discount_type === "percentage" ? `${coupon.discount_value}%` : formatCurrency(coupon.discount_value);
        const msg = `Olá ${customer.name}! 🎉 Use o cupom ${coupon.code} (${discountLabel} de desconto) no seu próximo pedido!`;
        sendWhatsApp(msg);
        logMessage?.({ phone: customer.phone, name: customer.name, text: msg, type: "coupon" });
        toast.success(`Cupom ${coupon.code} enviado via WhatsApp`);
      } else {
        const code = `CRM${customer.phone.replace(/\D/g, "").slice(-4)}${Date.now().toString(36).slice(-4).toUpperCase()}`;
        const expiresAt = couponDays ? new Date(Date.now() + parseInt(couponDays) * 24 * 60 * 60 * 1000).toISOString() : null;
        const { error } = await supabase.from("coupons").insert({
          restaurant_id: restaurantId,
          code,
          discount_type: couponType,
          discount_value: parseFloat(couponValue) || 10,
          max_uses: parseInt(couponMaxUses) || 1,
          min_order_value: couponMinOrder ? parseFloat(couponMinOrder) : null,
          expires_at: expiresAt,
          is_active: true,
        });
        if (error) throw error;
        const discountLabel = couponType === "percentage" ? `${couponValue}%` : formatCurrency(parseFloat(couponValue));
        const msg = `Olá ${customer.name}! 🎉 Preparamos um cupom exclusivo pra você: ${code} (${discountLabel} de desconto). Use no seu próximo pedido!`;
        sendWhatsApp(msg);
        logMessage?.({ phone: customer.phone, name: customer.name, text: msg, type: "coupon" });
        toast.success(`Cupom ${code} criado e enviado`);
      }
      setShowCouponDialog(false);
    } catch {
      toast.error("Erro ao enviar cupom");
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleOpenMessage = () => {
    setMessageTemplate(`Olá {nome}! 😊 Sentimos sua falta! Faz {dias_ausente} dias que você não pede. Que tal experimentar nosso cardápio atualizado?`);
    setShowMessageDialog(true);
  };

  const resolvedMessage = replaceVariables && customer ? replaceVariables(messageTemplate, customer) : messageTemplate;

  return (
    <>
      <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
        <SheetContent className="w-full sm:max-w-lg p-0">
          <SheetHeader className="p-6 pb-4">
            <div className="flex items-center justify-between">
              <SheetTitle className="text-lg">{customer.name}</SheetTitle>
              <Badge variant="outline" className={sc.class}>{sc.label}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">{customer.phone}</p>
          </SheetHeader>

          <ScrollArea className="h-[calc(100vh-120px)]">
            <div className="px-6 pb-6 space-y-6">
              {/* KPIs */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-lg border p-3 text-center">
                  <p className="text-[10px] uppercase text-muted-foreground">Pedidos</p>
                  <p className="text-lg font-bold">{customer.totalOrders}</p>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <p className="text-[10px] uppercase text-muted-foreground">Total Gasto</p>
                  <p className="text-lg font-bold">{formatCurrency(customer.totalSpent)}</p>
                </div>
                <div className="rounded-lg border p-3 text-center">
                  <p className="text-[10px] uppercase text-muted-foreground">Ticket Médio</p>
                  <p className="text-lg font-bold">{formatCurrency(customer.avgTicket)}</p>
                </div>
              </div>

              {/* Behavioral Data */}
              {behavior && (
                <>
                  <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
                    <h4 className="text-sm font-semibold flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-primary" /> Comportamento
                    </h4>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-muted-foreground">Dia preferido</p>
                          <p className="font-medium">{behavior.preferredDay}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-muted-foreground">Horário preferido</p>
                          <p className="font-medium">{behavior.preferredHour}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-muted-foreground">Canal preferido</p>
                          <p className="font-medium">{behavior.preferredChannel}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-muted-foreground">Pagamento</p>
                          <p className="font-medium">{behavior.preferredPayment}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-muted-foreground">Intervalo médio</p>
                          <p className="font-medium">{behavior.avgIntervalDays > 0 ? `${behavior.avgIntervalDays} dias` : "—"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <ShoppingBag className="h-3.5 w-3.5 text-muted-foreground" />
                        <div>
                          <p className="text-muted-foreground">Último produto</p>
                          <p className="font-medium truncate max-w-[120px]">{behavior.lastProduct}</p>
                        </div>
                      </div>
                    </div>
                    {behavior.daysSinceLastOrder > 0 && (
                      <p className="text-xs text-muted-foreground">
                        ⏱️ Último pedido há <strong>{behavior.daysSinceLastOrder} dias</strong>
                      </p>
                    )}
                  </div>
                </>
              )}

              {/* Actions */}
              <div className="flex gap-2">
                <Button size="sm" className="flex-1" onClick={handleOpenMessage}>
                  <MessageCircle className="h-4 w-4 mr-1" /> Mensagem
                </Button>
                <Button size="sm" variant="outline" className="flex-1" onClick={() => setShowCouponDialog(true)} disabled={!restaurantId}>
                  <Ticket className="h-4 w-4 mr-1" /> Enviar Cupom
                </Button>
              </div>

              <Separator />

              {/* Tags & Notes */}
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Tag className="h-4 w-4 text-primary" />
                  <h4 className="text-sm font-semibold">Tags</h4>
                </div>
                {/* Suggested tags */}
                <div className="flex flex-wrap gap-1 mb-2">
                  {suggestedTags.filter(t => !tags.includes(t)).map(t => (
                    <Badge key={t} variant="outline" className="text-[10px] cursor-pointer hover:bg-primary/10 transition-colors" onClick={() => addSuggestedTag(t)}>
                      <Plus className="h-2.5 w-2.5 mr-0.5" /> {t}
                    </Badge>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {tags.map(t => (
                    <Badge key={t} variant="secondary" className="text-xs gap-1">
                      {t}
                      <X className="h-3 w-3 cursor-pointer" onClick={() => removeTag(t)} />
                    </Badge>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input placeholder="Tag personalizada..." value={newTag} onChange={e => setNewTag(e.target.value)} className="h-8 text-xs" onKeyDown={e => e.key === "Enter" && addTag()} />
                  <Button size="sm" variant="outline" className="h-8" onClick={addTag}><Plus className="h-3 w-3" /></Button>
                </div>
              </div>

              <div>
                <div className="flex items-center gap-2 mb-2">
                  <StickyNote className="h-4 w-4 text-primary" />
                  <h4 className="text-sm font-semibold">Notas</h4>
                </div>
                <Textarea placeholder="Ex: Cliente prefere entregas à noite, alergia a amendoim..." value={notes} onChange={e => setNotes(e.target.value)} className="text-xs min-h-[60px]" />
                <Button size="sm" className="mt-2 w-full" onClick={handleSaveNotes} disabled={savingNotes}>
                  {savingNotes ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                  Salvar Tags e Notas
                </Button>
              </div>

              <Separator />

              {/* Campaign History */}
              {campaignLogs.length > 0 && (
                <>
                  <div className="flex items-center gap-2 mb-1">
                    <Megaphone className="h-4 w-4 text-primary" />
                    <h4 className="text-sm font-semibold">Campanhas Recebidas ({campaignLogs.length})</h4>
                  </div>
                  <div className="space-y-2">
                    {campaignLogs.slice(0, 5).map((log: any, i: number) => (
                      <div key={i} className="rounded-lg border p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-medium">{log.customer_campaigns?.name || "Campanha"}</span>
                          <span className="text-muted-foreground">{format(new Date(log.sent_at), "dd/MM/yyyy")}</span>
                        </div>
                        {log.coupon_code && (
                          <p className="text-muted-foreground mt-1">Cupom: <strong>{log.coupon_code}</strong></p>
                        )}
                      </div>
                    ))}
                  </div>
                  <Separator />
                </>
              )}

              {/* Loyalty */}
              {loyalty && (
                <>
                  <div className="flex items-center gap-2 mb-1">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    <h4 className="text-sm font-semibold">Programa de Fidelidade</h4>
                  </div>
                  <div className="rounded-lg border p-3">
                    <p className="text-sm">Pedidos no programa: <strong>{loyalty.orders_count}</strong></p>
                    {loyalty.last_reward_at && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Última recompensa: {format(new Date(loyalty.last_reward_at), "dd/MM/yyyy", { locale: ptBR })}
                      </p>
                    )}
                  </div>
                  <Separator />
                </>
              )}

              {/* Favorite Products */}
              {customer.favoriteProducts.length > 0 && (
                <>
                  <div className="flex items-center gap-2 mb-1">
                    <ShoppingBag className="h-4 w-4 text-primary" />
                    <h4 className="text-sm font-semibold">Produtos Favoritos</h4>
                  </div>
                  <div className="space-y-2">
                    {customer.favoriteProducts.map((p, i) => (
                      <div key={i} className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{p.name}</span>
                        <Badge variant="secondary" className="text-[10px]">{p.count}x</Badge>
                      </div>
                    ))}
                  </div>
                  <Separator />
                </>
              )}

              {/* Reviews */}
              {reviews.length > 0 && (
                <>
                  <div className="flex items-center gap-2 mb-1">
                    <Star className="h-4 w-4 text-yellow-500" />
                    <h4 className="text-sm font-semibold">Avaliações ({reviews.length})</h4>
                  </div>
                  <div className="space-y-2">
                    {reviews.slice(0, 5).map((r, i) => (
                      <div key={i} className="rounded-lg border p-3">
                        <div className="flex items-center gap-1 mb-1">
                          {Array.from({ length: 5 }).map((_, j) => (
                            <Star key={j} className={`h-3 w-3 ${j < r.rating ? "text-yellow-500 fill-yellow-500" : "text-muted-foreground/30"}`} />
                          ))}
                          <span className="text-[10px] text-muted-foreground ml-2">
                            {format(new Date(r.created_at), "dd/MM/yyyy")}
                          </span>
                        </div>
                        {r.comment && <p className="text-xs text-muted-foreground">{r.comment}</p>}
                      </div>
                    ))}
                  </div>
                  <Separator />
                </>
              )}

              {/* Order History */}
              <div className="flex items-center gap-2 mb-1">
                <TrendingUp className="h-4 w-4 text-primary" />
                <h4 className="text-sm font-semibold">Últimos Pedidos</h4>
              </div>
              <div className="space-y-2">
                {orders.slice(0, 10).map((o, i) => (
                  <div key={i} className="flex items-center justify-between text-sm rounded-lg border p-3">
                    <div>
                      <p className="font-medium">{formatCurrency(o.total_amount)}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {format(new Date(o.created_at), "dd/MM/yyyy HH:mm")} • {orderTypeLabels[o.order_type] || o.order_type}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge variant="outline" className="text-[10px]">{o.status}</Badge>
                      {(() => {
                        const ps = (o.payment_status ?? "").toLowerCase();
                        if (ps === "refunded" || ps === "chargeback") {
                          return <Badge variant="destructive" className="text-[10px]">Estornado</Badge>;
                        }
                        if (ps === "awaiting_payment") {
                          return <Badge variant="secondary" className="text-[10px]">Aguardando pgto</Badge>;
                        }
                        if (ps === "failed" || ps === "expired") {
                          return <Badge variant="destructive" className="text-[10px]">Pgto falhou</Badge>;
                        }
                        if (ps === "paid") {
                          return <Badge className="text-[10px] bg-emerald-600 text-white hover:bg-emerald-700">Pago</Badge>;
                        }
                        return null;
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </ScrollArea>
        </SheetContent>
      </Sheet>

      {/* Coupon Dialog */}
      <Dialog open={showCouponDialog} onOpenChange={setShowCouponDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ticket className="h-5 w-5 text-primary" /> Enviar Cupom para {customer.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Button size="sm" variant={couponMode === "new" ? "default" : "outline"} onClick={() => setCouponMode("new")} className="flex-1">
                Criar Novo
              </Button>
              <Button size="sm" variant={couponMode === "existing" ? "default" : "outline"} onClick={() => setCouponMode("existing")} className="flex-1" disabled={activeCoupons.length === 0}>
                Cupom Existente ({activeCoupons.length})
              </Button>
            </div>

            {couponMode === "existing" ? (
              <Select value={selectedCouponId} onValueChange={setSelectedCouponId}>
                <SelectTrigger><SelectValue placeholder="Selecione um cupom..." /></SelectTrigger>
                <SelectContent>
                  {activeCoupons.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {c.discount_type === "percentage" ? `${c.discount_value}%` : formatCurrency(c.discount_value)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Tipo</Label>
                    <Select value={couponType} onValueChange={setCouponType}>
                      <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="percentage">Percentual (%)</SelectItem>
                        <SelectItem value="fixed">Valor Fixo (R$)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Valor</Label>
                    <Input className="h-9" type="number" value={couponValue} onChange={e => setCouponValue(e.target.value)} />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Validade (dias)</Label>
                    <Input className="h-9" type="number" value={couponDays} onChange={e => setCouponDays(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Usos máx.</Label>
                    <Input className="h-9" type="number" value={couponMaxUses} onChange={e => setCouponMaxUses(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Pedido mín.</Label>
                    <Input className="h-9" type="number" placeholder="0" value={couponMinOrder} onChange={e => setCouponMinOrder(e.target.value)} />
                  </div>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCouponDialog(false)}>Cancelar</Button>
            <Button onClick={handleSendCoupon} disabled={creatingCoupon}>
              {creatingCoupon ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
              Enviar via WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Message Dialog */}
      <Dialog open={showMessageDialog} onOpenChange={setShowMessageDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-primary" /> Mensagem para {customer.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="text-xs mb-1.5 block">Variáveis disponíveis</Label>
              <div className="flex flex-wrap gap-1">
                {messageVariables.map(v => (
                  <Badge key={v.var} variant="outline" className="text-[10px] cursor-pointer hover:bg-primary/10" onClick={() => setMessageTemplate(prev => prev + v.var)}>
                    {v.var} <span className="text-muted-foreground ml-1">({v.desc})</span>
                  </Badge>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Mensagem</Label>
              <Textarea value={messageTemplate} onChange={e => setMessageTemplate(e.target.value)} rows={4} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs flex items-center gap-1"><Eye className="h-3 w-3" /> Preview</Label>
              <div className="rounded-lg border bg-muted/30 p-3 text-sm whitespace-pre-wrap">{resolvedMessage || "..."}</div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowMessageDialog(false)}>Cancelar</Button>
            <Button onClick={() => { sendWhatsApp(resolvedMessage); logMessage?.({ phone: customer.phone, name: customer.name, text: resolvedMessage, type: "manual" }); setShowMessageDialog(false); }}>
              <Send className="h-4 w-4 mr-1" /> Enviar via WhatsApp
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
