import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export interface WaiterCartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string | null;
  options: { groupName: string; name: string; price: number }[];
  observations?: string;
}

interface WaiterCartProps {
  items: WaiterCartItem[];
  onUpdateQty: (index: number, qty: number) => void;
  onRemove: (index: number) => void;
  onSubmit: () => void;
  total: number;
  tableNumber: string;
}

export function WaiterCart({ items, onUpdateQty, onRemove, onSubmit, total, tableNumber }: WaiterCartProps) {
  if (items.length === 0) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 bg-background border-t shadow-lg p-4 safe-bottom">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-primary" />
            <span className="font-medium text-sm">
              {items.reduce((s, i) => s + i.quantity, 0)} {items.reduce((s, i) => s + i.quantity, 0) === 1 ? "item" : "itens"} · Mesa {tableNumber}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-bold text-primary">{fmt(total)}</span>
            <Button size="sm" onClick={onSubmit}>
              Enviar Pedido
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface WaiterCartDetailProps {
  items: WaiterCartItem[];
  onUpdateQty: (index: number, qty: number) => void;
  onRemove: (index: number) => void;
  total: number;
}

export function WaiterCartDetail({ items, onUpdateQty, onRemove, total }: WaiterCartDetailProps) {
  if (items.length === 0) return null;

  return (
    <Card>
      <CardHeader className="py-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" />
          Carrinho ({items.length} {items.length === 1 ? "item" : "itens"})
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        {items.map((item, idx) => {
          const optionsPrice = item.options.reduce((s, o) => s + o.price, 0);
          const itemTotal = (item.price + optionsPrice) * item.quantity;
          return (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between">
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium truncate block">{item.name}</span>
                  {item.options.length > 0 && (
                    <span className="text-xs text-muted-foreground">
                      {item.options.map((o) => o.name).join(", ")}
                    </span>
                  )}
                  {item.observations && (
                    <span className="text-xs text-muted-foreground block italic">
                      Obs: {item.observations}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => onUpdateQty(idx, item.quantity - 1)}>
                    <Minus className="h-3 w-3" />
                  </Button>
                  <span className="w-6 text-center text-sm">{item.quantity}</span>
                  <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => onUpdateQty(idx, item.quantity + 1)}>
                    <Plus className="h-3 w-3" />
                  </Button>
                  <span className="text-sm font-medium w-20 text-right">{fmt(itemTotal)}</span>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => onRemove(idx)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
        <Separator />
        <div className="flex justify-between font-bold">
          <span>Total</span>
          <span className="text-primary">{fmt(total)}</span>
        </div>
      </CardContent>
    </Card>
  );
}
