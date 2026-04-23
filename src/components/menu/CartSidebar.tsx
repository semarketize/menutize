import { useCart, type CartItem } from "@/contexts/CartContext";
import { toast as sonnerToast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ShoppingBag, Plus, Minus, Trash2, Truck, Store, Loader2, Pencil, ClipboardList } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useNavigate, useParams } from "react-router-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import { ProductModal } from "@/components/menu/ProductModal";
import { UpsellSuggestions } from "@/components/menu/UpsellSuggestions";
import type { Product } from "@/hooks/useProducts";
import type { Tables } from "@/integrations/supabase/types";
import { useMenuTheme, hexToRgb } from "@/contexts/MenuThemeContext";

type Category = Tables<"categories">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface CartSidebarProps {
  products?: Product[];
  categories?: Category[];
}

export function CartSidebar({ products = [], categories = [] }: CartSidebarProps) {
  const { items, subtotal, totalItems, updateQuantity, removeItem, orderType } = useCart();
  const navigate = useNavigate();
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const [open, setOpen] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [badgePop, setBadgePop] = useState(false);
  const prevCount = useRef(totalItems);
  const [navigating, setNavigating] = useState(false);
  const [nudge, setNudge] = useState(false);
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [editProduct, setEditProduct] = useState<Product | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState<string | null>(null);
  const { primaryColor, secondaryColor } = useMenuTheme();

  const handleEditItem = useCallback(async (item: CartItem) => {
    setLoadingEdit(item.id);
    try {
      const product = products.find((entry) => entry.id === item.productId) || null;
      if (product) {
        setEditProduct(product);
        setEditingItem(item);
        setEditModalOpen(true);
      } else {
        sonnerToast.error("Esse produto não está mais disponível.");
        removeItem(item.id);
      }
    } finally {
      setLoadingEdit(null);
    }
  }, [products, removeItem]);

  const handleCheckout = () => {
    if (navigating) return;
    setNavigating(true);
    // Aguarda 1 frame pra spinner aparecer antes da navegação resolver
    requestAnimationFrame(() => {
      navigate(`/menu/${slugOrId}/delivery/checkout`);
    });
  };

  useEffect(() => {
    if (totalItems === 0 || open) return;
    const id = setInterval(() => {
      setNudge(true);
      setTimeout(() => setNudge(false), 700);
    }, 5000);
    return () => clearInterval(id);
  }, [totalItems, open]);

  useEffect(() => {
    if (totalItems !== prevCount.current) {
      if (totalItems > prevCount.current) {
        setPulse(true);
        setTimeout(() => setPulse(false), 600);
      }
      setBadgePop(true);
      const t = setTimeout(() => setBadgePop(false), 300);
      prevCount.current = totalItems;
      return () => clearTimeout(t);
    }
  }, [totalItems]);

  const isPickup = orderType === "pickup";

  const fabStyle: React.CSSProperties = {
    background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
    boxShadow: `0 4px 12px rgba(${hexToRgb(primaryColor)}, 0.3)`,
    border: 0,
  };

  return (
    <>
    <Sheet open={open} onOpenChange={setOpen}>
      {totalItems > 0 && !navigating && (
        <SheetTrigger asChild>
          <Button
            className={`fixed bottom-[8.5rem] right-4 md:bottom-[4.5rem] md:right-6 h-12 w-12 rounded-full shadow-xl z-50 border-0 ring-2 ring-offset-2 transition-transform ${pulse ? "animate-[pulse_0.6s_ease-in-out]" : ""} ${nudge ? "md:animate-none animate-cart-nudge" : ""}`}
            style={fabStyle}
            size="icon"
          >
            <ShoppingBag className="h-6 w-6 text-white" />
            <span
              className="absolute -top-1 -right-1 h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold transition-transform duration-300 pointer-events-none"
              style={{
                color: primaryColor,
                backgroundColor: "#ffffff",
                border: `2px solid ${primaryColor}`,
                transform: badgePop ? "scale(1.25)" : "scale(1)",
              }}
            >
              {totalItems}
            </span>
          </Button>
        </SheetTrigger>
      )}

      <SheetContent className="flex flex-col w-full sm:max-w-md p-0" style={{ backgroundColor: "#fafafa" }}>
        <SheetHeader className="px-6 py-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" />
            Carrinho ({totalItems} {totalItems === 1 ? "item" : "itens"})
          </SheetTitle>
          <div className="flex items-center gap-1.5 text-xs text-gray-500 mt-1">
            {isPickup ? (
              <><Store className="h-3 w-3" /> Retirada</>
            ) : (
              <><Truck className="h-3 w-3" /> Entrega</>
            )}
          </div>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <ShoppingBag className="h-10 w-10 opacity-30" />
            Seu carrinho está vazio
            <button
              type="button"
              className="inline-flex items-center justify-center gap-1.5 text-sm h-9 px-3 rounded-md text-gray-600 transition-colors"
              onClick={() => { setOpen(false); navigate(`/menu/${slugOrId}/meus-pedidos`); }}
              onMouseEnter={(e) => { e.currentTarget.style.color = primaryColor; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = ""; }}
            >
              <ClipboardList className="h-4 w-4" />
              Meus Pedidos
            </button>
          </div>
        ) : (
          <>
            <ScrollArea className="flex-1 px-6">
              <div className="space-y-4 py-4">
                {items.map((item) => {
                  const optionsTotal = item.options.reduce((s, o) => s + o.price, 0);
                  const lineTotal = (item.price + optionsTotal) * item.quantity;
                  return (
                    <div key={item.id} className="space-y-3">
                      <div className="flex gap-3">
                        {item.image_url && (
                          <img src={item.image_url} alt="" className="h-20 w-20 rounded-lg object-cover shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm">{item.name}</p>
                          {item.options.length > 0 && (() => {
                            const grouped = item.options.reduce((acc, o) => {
                              if (!acc[o.groupName]) acc[o.groupName] = [];
                              acc[o.groupName].push(o);
                              return acc;
                            }, {} as Record<string, typeof item.options>);
                            return Object.entries(grouped).map(([group, opts]) => (
                              <p key={group} className="text-xs text-gray-500">
                                <span className="font-medium">{group}:</span>{" "}
                                {opts.map(o => o.name + (o.price > 0 ? ` (+${fmt(o.price)})` : "")).join(", ")}
                              </p>
                            ));
                          })()}
                          {item.comboItems && item.comboItems.length > 0 && (
                            <p className="text-xs" style={{ color: primaryColor }}>
                              Combo: {item.comboItems.map((c) => c.name).join(", ")}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-xs text-gray-400 italic">Obs: {item.notes}</p>
                          )}
                          <p className="text-sm font-bold text-green-700 mt-1">{fmt(lineTotal)}</p>
                          <div className="flex items-center gap-1.5 mt-2">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.id, item.quantity - 1)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.id, item.quantity + 1)}
                              className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground ml-auto" onClick={() => handleEditItem(item)} disabled={loadingEdit === item.id}>
                              {loadingEdit === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-red-50" onClick={() => removeItem(item.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                      <Separator />
                    </div>
                  );
                })}
              </div>
              <div className="pb-4">
                <UpsellSuggestions menuData={{ restaurant: null as any, products, categories, banners: [], fetchedAt: "" }} onAdded={() => { /* keep sheet open */ }} />
              </div>
            </ScrollArea>
            <div className="flex flex-col gap-3 px-6 py-4 border-t bg-gray-50">
              <div className="flex justify-between items-center w-full">
                <span className="text-lg font-semibold">Subtotal</span>
                <span className="text-lg font-bold text-green-700">{fmt(subtotal)}</span>
              </div>
              <Button
                className="w-full border-0 rounded-full h-12 text-base font-semibold text-white"
                style={{ backgroundColor: primaryColor }}
                size="lg"
                disabled={navigating}
                onClick={handleCheckout}
                onMouseEnter={(e) => { e.currentTarget.style.filter = "brightness(0.9)"; }}
                onMouseLeave={(e) => { e.currentTarget.style.filter = ""; }}
              >
                {navigating ? <><Loader2 className="h-5 w-5 animate-spin" /> Aguarde...</> : "Finalizar Pedido"}
              </Button>
              <button
                type="button"
                className="w-full inline-flex items-center justify-center gap-1.5 text-sm h-10 rounded-md text-gray-600 transition-colors"
                onClick={() => { setOpen(false); navigate(`/menu/${slugOrId}/meus-pedidos`); }}
                onMouseEnter={(e) => { e.currentTarget.style.color = primaryColor; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = ""; }}
              >
                <ClipboardList className="h-4 w-4" />
                Meus Pedidos
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>

    <ProductModal
      open={editModalOpen}
      onOpenChange={(v) => {
        setEditModalOpen(v);
        if (!v) {
          setEditingItem(null);
          setEditProduct(null);
        }
      }}
      product={editProduct}
      editingItem={editingItem}
    />
    </>
  );
}
