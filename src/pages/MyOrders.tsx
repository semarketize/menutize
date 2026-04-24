import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Search, Loader2, Package, Clock, Truck, Store, UtensilsCrossed } from "lucide-react";
import { maskPhone } from "@/lib/masks";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { useToast } from "@/hooks/use-toast";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusConfig: Record<string, { label: string; bg: string; color: string }> = {
  pending: { label: "Pendente", bg: "#fef3c7", color: "#92400e" },
  confirmed: { label: "Confirmado", bg: "#dbeafe", color: "#1e40af" },
  preparing: { label: "Preparando", bg: "#fed7aa", color: "#9a3412" },
  ready: { label: "Pronto", bg: "#ede9fe", color: "#5b21b6" },
  out_for_delivery: { label: "A caminho", bg: "#cffafe", color: "#155e75" },
  delivered: { label: "Entregue", bg: "#d1fae5", color: "#065f46" },
  cancelled: { label: "Cancelado", bg: "#fee2e2", color: "#991b1b" },
};

interface RecentOrder {
  orderId: string;
  orderNumber: number;
  slugOrId: string;
  createdAt: string;
}

interface OrderResult {
  id: string;
  order_number: number;
  status: string;
  total_amount: number;
  created_at: string;
  order_type: string;
}

const orderTypeConfig: Record<string, { label: string; Icon: typeof Truck }> = {
  delivery: { label: "Delivery", Icon: Truck },
  pickup: { label: "Retirada", Icon: Store },
  dine_in: { label: "Mesa", Icon: UtensilsCrossed },
};

export default function MyOrders() {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const navigate = useNavigate();
  const { data: restaurant } = useResolvedRestaurant(slugOrId);
  const restaurantId = restaurant?.id;
  const primaryColor = restaurant?.theme_primary_color || "#ea580c";

  const [phone, setPhone] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<OrderResult[] | null>(null);
  const [searchError, setSearchError] = useState(false);
  const [localOrders, setLocalOrders] = useState<OrderResult[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    if (!restaurantId) return;

    const storageKey = `recent_orders_${slugOrId}`;
    const recent: RecentOrder[] = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (recent.length === 0) {
      setLoadingLocal(false);
      return;
    }

    const ids = recent.map((r) => r.orderId);
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("search-orders-by-phone", {
          body: { restaurant_id: restaurantId, mode: "by_ids", ids },
        });
        if (error) throw error;
        const orders = (data?.orders as OrderResult[]) || [];
        setLocalOrders(orders);

        // Clean up localStorage: drop ids that no longer exist in the DB.
        if (orders.length !== recent.length) {
          const validIds = new Set(orders.map((o) => o.id));
          const cleaned = recent.filter((r) => validIds.has(r.orderId));
          localStorage.setItem(storageKey, JSON.stringify(cleaned));
        }
      } catch (err) {
        console.error("Failed to load local orders:", err);
        setLocalOrders([]);
      } finally {
        setLoadingLocal(false);
      }
    })();
  }, [restaurantId, slugOrId]);

  const handleSearch = async () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || !restaurantId) return;

    setSearching(true);
    setSearchError(false);
    try {
      const { data, error } = await supabase.functions.invoke("search-orders-by-phone", {
        body: { restaurant_id: restaurantId, phone: digits },
      });
      if (error) throw error;
      setSearchResults((data?.orders as OrderResult[]) || []);
    } catch (err) {
      console.error("[MyOrders] Search error:", err);
      setSearchResults([]);
      setSearchError(true);
      toast({
        title: "Erro ao buscar pedidos",
        description: "Não foi possível consultar agora. Tente novamente em instantes.",
        variant: "destructive",
      });
    }
    setSearching(false);
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

  const renderOrder = (order: OrderResult) => {
    const st = statusConfig[order.status] || statusConfig.pending;
    const ot = orderTypeConfig[order.order_type] || { label: order.order_type, Icon: Package };
    const TypeIcon = ot.Icon;
    return (
      <Link key={order.id} to={`/menu/${slugOrId}/pedido/${order.id}`}>
        <Card
          className="transition-colors cursor-pointer"
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${primaryColor}0d`; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = ""; }}
        >
          <CardContent className="py-3.5 px-4 space-y-2">
            {/* Linha 1: número + status badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-9 w-9 rounded-full bg-muted flex items-center justify-center shrink-0">
                  <Package className="h-4.5 w-4.5 text-muted-foreground" style={{ width: 18, height: 18 }} />
                </div>
                <p className="font-semibold text-sm">Pedido #{order.order_number}</p>
              </div>
              <span
                className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap"
                style={{ backgroundColor: st.bg, color: st.color }}
              >
                {st.label}
              </span>
            </div>

            {/* Linha 2: tipo + data */}
            <div className="flex items-center justify-between text-xs text-muted-foreground pl-11">
              <div className="flex items-center gap-1.5">
                <TypeIcon className="h-3.5 w-3.5" />
                <span>{ot.label}</span>
                <span>•</span>
                <Clock className="h-3 w-3" />
                <span>{formatDate(order.created_at)}</span>
              </div>
            </div>

            {/* Linha 3: total */}
            <div className="flex justify-end pl-11">
              <p className="text-base font-bold text-green-700">{fmt(Number(order.total_amount))}</p>
            </div>
          </CardContent>
        </Card>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-[#fafafa] p-4" style={{ '--menu-primary': primaryColor } as React.CSSProperties}>
      <div className="max-w-lg mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="shrink-0 inline-flex items-center justify-center h-10 w-10 rounded-md text-gray-700 transition-colors"
            onMouseEnter={(e) => { e.currentTarget.style.color = primaryColor; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = ""; }}
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-bold">Meus Pedidos</h1>
        </div>

        {/* Search by phone */}
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">Busque seus pedidos pelo telefone:</p>
          <div className="flex gap-2">
            <Input
              placeholder="(00) 00000-0000"
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              className="flex-1 menu-focus-ring"
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            />
            <Button
              onClick={handleSearch}
              disabled={searching || phone.replace(/\D/g, "").length < 10}
              className="text-white"
              style={{ backgroundColor: primaryColor }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {/* Search results */}
        {searchResults !== null && (
          <div className="space-y-3">
            <Separator />
            <h2 className="text-sm font-semibold text-muted-foreground">Resultados da busca</h2>
            {searchError ? (
              <div className="text-center py-6 space-y-2">
                <p className="text-sm text-destructive">Erro ao buscar pedidos.</p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSearch}
                  disabled={searching}
                >
                  Tentar novamente
                </Button>
              </div>
            ) : searchResults.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">Nenhum pedido encontrado para este telefone.</p>
            ) : (
              <div className="space-y-2">{searchResults.map(renderOrder)}</div>
            )}
          </div>
        )}

        {/* Recent orders from localStorage */}
        {localOrders.length > 0 && (
          <div className="space-y-3">
            <Separator />
            <h2 className="text-sm font-semibold text-muted-foreground">Pedidos recentes neste dispositivo</h2>
            <div className="space-y-2">{localOrders.map(renderOrder)}</div>
          </div>
        )}

        {!loadingLocal && localOrders.length === 0 && searchResults === null && (
          <div className="text-center py-10 space-y-2">
            <Package className="h-12 w-12 mx-auto text-muted-foreground/40" />
            <p className="text-muted-foreground text-sm">Nenhum pedido recente encontrado.</p>
            <p className="text-muted-foreground text-xs">Use o campo acima para buscar pelo seu telefone.</p>
          </div>
        )}

        {loadingLocal && (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        <Link
          to={`/menu/${slugOrId}/delivery`}
          className="block w-full text-center text-sm font-medium h-10 leading-10 rounded-md border bg-white transition-colors"
          style={{ borderColor: primaryColor, color: primaryColor }}
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${primaryColor}0d`; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "#ffffff"; }}
        >
          Voltar ao cardápio
        </Link>
      </div>
    </div>
  );
}
