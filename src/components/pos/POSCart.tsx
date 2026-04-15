import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Minus, Plus, Trash2, ShoppingBag, CreditCard, PackageOpen } from "lucide-react";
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
      <div className="flex items-center justify-between px-4 py-3 border-b bg-primary/5">
        <h3 className="font-semibold flex items-center gap-2 text-sm">
          <ShoppingBag className="h-4 w-4 text-primary" />
          Venda Atual
          {totalItems > 0 && (
            <span className="bg-primary text-primary-foreground text-[10px] font-bold rounded-full h-5 min-w-[20px] flex items-center justify-center px-1.5 animate-in zoom-in-50 duration-200">
              {totalItems}
            </span>
          )}
        </h3>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear} className="text-destructive hover:text-destructive hover:bg-destructive/10 text-xs h-7 px-2">
            <Trash2 className="h-3 w-3 mr-1" />
            Limpar
          </Button>
        )}
      </div>

      {/* Items */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-0.5">
        {items.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground">
            <div className="rounded-full bg-muted/60 p-5">
              <PackageOpen className="h-10 w-10 opacity-30" />
            </div>
            <div className="text-center space-y-1">
              <p className="text-sm font-medium">Carrinho vazio</p>
              <p className="text-xs opacity-60">Clique nos produtos para adicionar</p>
            </div>
          </div>
        )}
        {items.map((item, idx) => (
          <div
            key={item.id}
            className="py-2 px-2 rounded-md hover:bg-muted/40 transition-colors group"
            style={{ borderBottom: idx < items.length - 1 ? '1px solid hsl(var(--border) / 0.3)' : 'none' }}
          >
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{item.name}</p>
                <p className="text-[11px] text-muted-foreground">{fmt(item.price)} un.</p>
              </div>
              <div className="flex items-center gap-0.5 bg-muted/50 rounded-full px-0.5 py-0.5">
                <Button variant="ghost" size="icon" className="h-5 w-5 rounded-full hover:bg-background" onClick={() => onUpdateQty(item.id, item.quantity - 1)}>
                  <Minus className="h-3 w-3" />
                </Button>
                <span className="text-xs font-semibold w-5 text-center">{item.quantity}</span>
                <Button variant="ghost" size="icon" className="h-5 w-5 rounded-full hover:bg-background" onClick={() => onUpdateQty(item.id, item.quantity + 1)}>
                  <Plus className="h-3 w-3" />
                </Button>
              </div>
              <span className="text-sm font-semibold w-16 text-right tabular-nums">{fmt(item.price * item.quantity)}</span>
              <Button variant="ghost" size="icon" className="h-5 w-5 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => onRemove(item.id)}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            {item.options && item.options.length > 0 && (
              <div className="ml-1 mt-1 space-y-0">
                {item.options.map((opt, i) => (
                  <p key={i} className="text-[10px] text-muted-foreground pl-1 border-l-2 border-primary/20">
                    {opt.name}{opt.price > 0 ? ` (+${fmt(opt.price)})` : ""}
                  </p>
                ))}
              </div>
            )}
            {item.notes && (
              <p className="ml-1 mt-1 text-[10px] text-muted-foreground italic pl-1 border-l-2 border-amber-400/40">Obs: {item.notes}</p>
            )}
          </div>
        ))}
      </div>

      {/* Totals */}
      <div className="border-t px-4 py-3 space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="tabular-nums">{fmt(subtotal)}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Desconto</span>
          <Input
            type="number"
            min={0}
            step={0.01}
            value={discount || ""}
            onChange={(e) => onDiscountChange(Number(e.target.value) || 0)}
            className="h-7 w-24 text-right text-sm ml-auto tabular-nums"
            placeholder="0,00"
          />
        </div>
        <div className="flex justify-between items-center pt-2 border-t border-dashed">
          <span className="text-base font-bold">Total</span>
          <span className="text-xl font-bold text-primary tabular-nums">{fmt(total)}</span>
        </div>
        <Button
          className="w-full gap-2 h-11 text-sm font-semibold shadow-sm"
          size="lg"
          disabled={items.length === 0}
          onClick={onCheckout}
        >
          <CreditCard className="h-4 w-4" />
          Finalizar Venda
        </Button>
      </div>
    </div>
  );
}
