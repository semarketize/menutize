import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { MessageCircle, Send, ShoppingBag, Star, Trophy, TrendingUp } from "lucide-react";
import { CRMCustomer } from "@/hooks/useCRM";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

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

interface Props {
  customer: CRMCustomer | null;
  open: boolean;
  onClose: () => void;
  reviews: { rating: number; comment: string | null; created_at: string }[];
  loyalty: { orders_count: number; last_reward_at: string | null } | null;
  orders: any[];
  restaurantPhone?: string;
}

export function CustomerProfile({ customer, open, onClose, reviews, loyalty, orders, restaurantPhone }: Props) {
  if (!customer) return null;

  const sc = statusConfig[customer.status];

  const sendWhatsApp = (message: string) => {
    const phone = customer.phone.replace(/\D/g, "");
    const fullPhone = phone.startsWith("55") ? phone : `55${phone}`;
    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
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

            {/* Actions */}
            <div className="flex gap-2">
              <Button size="sm" className="flex-1" onClick={() => sendWhatsApp(
                `Olá ${customer.name}! 😊 Temos novidades especiais para você. Confira nosso cardápio!`
              )}>
                <MessageCircle className="h-4 w-4 mr-1" /> Enviar Mensagem
              </Button>
              <Button size="sm" variant="outline" className="flex-1" onClick={() => sendWhatsApp(
                `Olá ${customer.name}! 🎉 Preparamos um cupom especial para você! Use na sua próxima compra.`
              )}>
                <Send className="h-4 w-4 mr-1" /> Enviar Cupom
              </Button>
            </div>

            <Separator />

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
                  <Badge variant="outline" className="text-[10px]">{o.status}</Badge>
                </div>
              ))}
            </div>
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
