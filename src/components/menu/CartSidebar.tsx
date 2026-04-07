import { useCart } from "@/contexts/CartContext";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetFooter } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ShoppingBag, Plus, Minus, Trash2, Truck, Store } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useNavigate, useParams } from "react-router-dom";
import { useState } from "react";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export function CartSidebar() {
  const { items, subtotal, totalItems, updateQuantity, removeItem, orderType } = useCart();
  const navigate = useNavigate();
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const [open, setOpen] = useState(false);

  const isPickup = orderType === "pickup";

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {/* Desktop FAB */}
      <SheetTrigger asChild>
        <Button className="hidden md:flex fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg z-50 btn-gradient-orange border-0" size="icon">
          <ShoppingBag className="h-6 w-6" />
          {totalItems > 0 && (
            <Badge className="absolute -top-1 -right-1 h-6 w-6 rounded-full p-0 flex items-center justify-center text-xs bg-white text-orange-600 border-2 border-white">
              {totalItems}
            </Badge>
          )}
        </Button>
      </SheetTrigger>

      {/* Mobile bottom bar */}
      {totalItems > 0 && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-[4.5rem] left-4 right-4 z-50 md:hidden bg-orange-500 hover:bg-orange-600 text-white py-3.5 rounded-full flex items-center justify-between px-5 shadow-lg shine-effect transition-colors"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" />
            <Badge className="h-5 w-5 rounded-full p-0 flex items-center justify-center text-[10px] bg-white text-orange-600 font-bold">
              {totalItems}
            </Badge>
            <span className="text-sm font-semibold">Ver sacola</span>
          </div>
          <span className="font-bold">{fmt(subtotal)}</span>
        </button>
      )}

      <SheetContent className="flex flex-col w-full sm:max-w-md p-0">
        <SheetHeader className="px-6 py-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5" />
            Seu Pedido ({totalItems} {totalItems === 1 ? "item" : "itens"})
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
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            Seu carrinho está vazio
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
                          {item.options.length > 0 && (
                            <p className="text-xs text-gray-500 truncate">
                              {item.options.map((o) => o.name).join(", ")}
                            </p>
                          )}
                          {item.comboItems && item.comboItems.length > 0 && (
                            <p className="text-xs text-orange-600 truncate">
                              Combo: {item.comboItems.map((c) => c.name).join(", ")}
                            </p>
                          )}
                          {item.notes && (
                            <p className="text-xs text-gray-400 italic truncate">Obs: {item.notes}</p>
                          )}
                          <p className="text-sm font-bold text-green-700 mt-1">{fmt(lineTotal)}</p>
                          <div className="flex items-center gap-1.5 mt-2">
                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateQuantity(item.id, item.quantity - 1)}>
                              <Minus className="h-3 w-3" />
                            </Button>
                            <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => updateQuantity(item.id, item.quantity + 1)}>
                              <Plus className="h-3 w-3" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-red-500 hover:bg-red-50 ml-auto" onClick={() => removeItem(item.id)}>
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
            </ScrollArea>
            <SheetFooter className="flex-col gap-3 px-6 py-4 border-t bg-gray-50">
              <div className="flex justify-between items-center w-full">
                <span className="text-lg font-semibold">Subtotal</span>
                <span className="text-lg font-bold text-green-700">{fmt(subtotal)}</span>
              </div>
              <Button className="w-full bg-orange-600 hover:bg-orange-700 border-0 rounded-full h-12 text-base font-semibold" size="lg" onClick={() => { setOpen(false); navigate(`/menu/${slugOrId}/delivery/checkout`); }}>
                Finalizar Pedido
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
