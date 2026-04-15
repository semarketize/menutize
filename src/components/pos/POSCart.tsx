import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, Plus, Trash2, ShoppingCart } from "lucide-react";

export interface POSCartItem {
  id: string;
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string | null;
}

interface Props {
  items: POSCartItem[];
  onUpdateQty: (id: string, qty: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onCheckout: () => void;
  discount: number;
  onDiscountChange: (v: number) => void;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export function POSCart({ items, onUpdateQty, onRemove, onClear, onCheckout, discount, onDiscountChange }: Props) {
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const total = Math.max(0, subtotal - discount);

  return (
    <div className="flex flex-col h-full border-l">
      <div className="flex items-center justify-between px-4 py-3 border-b">
        <h3 className="font-semibold flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" />
          Venda
        </h3>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear} className="text-destructive text-xs">
            Limpar
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">Adicione produtos</p>
        )}
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 py-1.5 border-b last:border-0">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{item.name}</p>
              <p className="text-xs text-muted-foreground">{fmt(item.price)}</p>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => onUpdateQty(item.id, item.quantity - 1)}>
                <Minus className="h-3 w-3" />
              </Button>
              <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
              <Button variant="outline" size="icon" className="h-6 w-6" onClick={() => onUpdateQty(item.id, item.quantity + 1)}>
                <Plus className="h-3 w-3" />
              </Button>
            </div>
            <span className="text-sm font-semibold w-16 text-right">{fmt(item.price * item.quantity)}</span>
            <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => onRemove(item.id)}>
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        ))}
      </div>

      <div className="border-t px-4 py-3 space-y-2">
        <div className="flex justify-between text-sm">
          <span>Subtotal</span>
          <span>{fmt(subtotal)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm">Desconto</span>
          <Input
            type="number"
            min={0}
            step={0.01}
            value={discount || ""}
            onChange={(e) => onDiscountChange(Number(e.target.value) || 0)}
            className="h-7 w-24 text-right text-sm ml-auto"
            placeholder="0,00"
          />
        </div>
        <div className="flex justify-between text-lg font-bold pt-1 border-t">
          <span>Total</span>
          <span>{fmt(total)}</span>
        </div>
        <Button className="w-full" size="lg" disabled={items.length === 0} onClick={onCheckout}>
          Finalizar Venda
        </Button>
      </div>
    </div>
  );
}
