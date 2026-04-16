import { useState, useEffect } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Search, Loader2, Package, Clock } from "lucide-react";
import { maskPhone } from "@/lib/masks";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusLabels: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Pendente", variant: "secondary" },
  confirmed: { label: "Confirmado", variant: "outline" },
  preparing: { label: "Preparando", variant: "default" },
  ready: { label: "Pronto", variant: "default" },
  delivered: { label: "Entregue", variant: "secondary" },
  cancelled: { label: "Cancelado", variant: "destructive" },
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

export default function MyOrders() {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const navigate = useNavigate();
  const { data: restaurant } = useResolvedRestaurant(slugOrId);
  const restaurantId = restaurant?.id;
  const primaryColor = restaurant?.theme_primary_color || "#ea580c";

  const [phone, setPhone] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<OrderResult[] | null>(null);
  const [localOrders, setLocalOrders] = useState<OrderResult[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(true);

  useEffect(() => {
    if (!restaurantId) return;

    const storageKey = `recent_orders_${slugOrId}`;
    const recent: RecentOrder[] = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (recent.length === 0) {
      setLoadingLocal(false);
      return;
    }

    const ids = recent.map((r) => r.orderId);
    supabase
      .from("orders")
      .select("id, order_number, status, total_amount, created_at, order_type")
      .in("id", ids)
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        setLocalOrders((data as OrderResult[]) || []);
        setLoadingLocal(false);
      });
  }, [restaurantId, slugOrId]);

  const handleSearch = async () => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 10 || !restaurantId) return;

    setSearching(true);
    try {
      const { data, error } = await supabase.functions.invoke("search-orders-by-phone", {
        body: { restaurant_id: restaurantId, phone: digits },
      });
      if (error) throw error;
      setSearchResults((data?.orders as OrderResult[]) || []);
    } catch (err) {
      console.error("Search error:", err);
      setSearchResults([]);
    }
    setSearching(false);
  };

  const formatDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

  const orderTypeLabels: Record<string, string> = {
    delivery: "Delivery",
    pickup: "Retirada",
    dine_in: "Mesa",
  };

  const renderOrder = (order: OrderResult) => {
    const st = statusLabels[order.status] || statusLabels.pending;
    return (
      <Link key={order.id} to={`/menu/${slugOrId}/pedido/${order.id}`}>
        <Card
          className="transition-colors cursor-pointer"
          onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = `${primaryColor}0d`; }}
          onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = ""; }}
        >
          <CardContent className="py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                <Package className="h-5 w-5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm">Pedido #{order.order_number}</p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  <span>{formatDate(order.created_at)}</span>
                  <span>•</span>
                  <span>{orderTypeLabels[order.order_type] || order.order_type}</span>
                </div>
              </div>
            </div>
            <div className="text-right shrink-0 space-y-1">
              <Badge variant={st.variant} className="text-xs">{st.label}</Badge>
              <p className="text-sm font-bold">{fmt(Number(order.total_amount))}</p>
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
            {searchResults.length === 0 ? (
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
