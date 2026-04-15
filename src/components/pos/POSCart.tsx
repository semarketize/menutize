import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, Plus, Trash2, ShoppingCart, CreditCard } from "lucide-react";
import type { POSCartOption, POSComboItem } from "./POSProductOptionsDialog";

export interface POSCartItem {
  id: string;
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  image_url?: string | null;
  options?: POSCartOption[];
  comboItems?: POSComboItem[];
  notes?: string;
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
  const totalItems = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="flex flex-col h-full border-l bg-card">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/40">
        <h3 className="font-semibold flex items-center gap-2 text-sm">
          <ShoppingCart className="h-4 w-4" />
          Venda
          {totalItems > 0 && (
            <span className="bg-primary text-primary-foreground text-[10px] font-bold rounded-full h-5 min-w-[20px] flex items-center justify-center px-1">
              {totalItems}
            </span>
          )}
        </h3>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear} className="text-destructive text-xs h-7">
            Limpar
          </Button>
        )}
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1">
        {items.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-muted-foreground">
            <ShoppingCart className="h-10 w-10 opacity-20" />
            <p className="text-sm">Adicione produtos</p>
            <p className="text-xs opacity-60">Clique nos itens ao lado</p>
          </div>
        )}
        {items.map((item) => (
          <div key={item.id} className="py-2 border-b border-border/40 last:border-0">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{item.name}</p>
                <p className="text-xs text-muted-foreground">{fmt(item.price)}</p>
              </div>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" className="h-6 w-6 rounded-full" onClick={() => onUpdateQty(item.id, item.quantity - 1)}>
                  <Minus className="h-3 w-3" />
                </Button>
                <span className="text-sm font-medium w-6 text-center">{item.quantity}</span>
                <Button variant="outline" size="icon" className="h-6 w-6 rounded-full" onClick={() => onUpdateQty(item.id, item.quantity + 1)}>
                  <Plus className="h-3 w-3" />
                </Button>
              </div>
              <span className="text-sm font-semibold w-16 text-right">{fmt(item.price * item.quantity)}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive" onClick={() => onRemove(item.id)}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            {item.options && item.options.length > 0 && (
              <div className="ml-2 mt-0.5 space-y-0">
                {item.options.map((opt, i) => (
                  <p key={i} className="text-[11px] text-muted-foreground">
                    + {opt.name}{opt.price > 0 ? ` (${fmt(opt.price)})` : ""}
                  </p>
                ))}
              </div>
            )}
            {item.notes && (
              <p className="ml-2 mt-0.5 text-[11px] text-muted-foreground italic">Obs: {item.notes}</p>
            )}
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="border-t px-4 py-3 space-y-2 bg-muted/20">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Subtotal</span>
          <span>{fmt(subtotal)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Desconto</span>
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
        <div className="flex justify-between items-center text-lg font-bold pt-2 border-t">
          <span>Total</span>
          <span className="text-primary">{fmt(total)}</span>
        </div>
        <Button className="w-full gap-2" size="lg" disabled={items.length === 0} onClick={onCheckout}>
          <CreditCard className="h-4 w-4" />
          Finalizar Venda
        </Button>
      </div>
    </div>
  );
}
