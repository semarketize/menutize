import { useCart } from "@/contexts/CartContext";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetFooter } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ShoppingCart, Plus, Minus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useNavigate } from "react-router-dom";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export function CartSidebar() {
  const { items, subtotal, totalItems, updateQuantity, removeItem, restaurantId, orderType } = useCart();
  const navigate = useNavigate();

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg z-50 btn-gradient-orange border-0" size="icon">
          <ShoppingCart className="h-6 w-6" />
          {totalItems > 0 && (
            <Badge className="absolute -top-1 -right-1 h-6 w-6 rounded-full p-0 flex items-center justify-center text-xs">
              {totalItems}
            </Badge>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent className="flex flex-col w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Seu Pedido ({totalItems} {totalItems === 1 ? "item" : "itens"})</SheetTitle>
        </SheetHeader>

        {items.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            Seu carrinho está vazio
          </div>
        ) : (
          <>
            <ScrollArea className="flex-1 -mx-6 px-6">
              <div className="space-y-4 py-4">
                {items.map((item) => {
                  const optionsTotal = item.options.reduce((s, o) => s + o.price, 0);
                  const lineTotal = (item.price + optionsTotal) * item.quantity;
                  return (
                    <div key={item.id} className="space-y-2">
                      <div className="flex gap-3">
                        {item.image_url && (
                          <img src={item.image_url} alt="" className="h-14 w-14 rounded object-cover shrink-0" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{item.name}</p>
                          {item.options.length > 0 && (
                            <p className="text-xs text-muted-foreground truncate">
                              {item.options.map((o) => o.name).join(", ")}
                            </p>
                          )}
                          <p className="text-sm font-semibold text-primary mt-0.5">{fmt(lineTotal)}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQuantity(item.id, item.quantity - 1)}>
                            <Minus className="h-3 w-3" />
                          </Button>
                          <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
                          <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => updateQuantity(item.id, item.quantity + 1)}>
                            <Plus className="h-3 w-3" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => removeItem(item.id)}>
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                      <Separator />
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
            <SheetFooter className="flex-col gap-3 mt-4">
              <div className="flex justify-between items-center w-full">
                <span className="text-lg font-semibold">Subtotal</span>
                <span className="text-lg font-bold text-primary">{fmt(subtotal)}</span>
              </div>
              <Button className="w-full btn-gradient-orange border-0" size="lg" onClick={() => navigate(`/menu/${restaurantId}/${orderType === "delivery" ? "delivery" : "mesa"}/checkout`)}>
                Finalizar Pedido
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
