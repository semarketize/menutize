import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Minus, Plus, Percent } from "lucide-react";
import { useCart, type CartItemOption } from "@/contexts/CartContext";
import type { Product } from "@/hooks/useProducts";
import { isSaleActiveToday } from "@/lib/sale-utils";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface OptionGroup {
  name: string;
  type: "single" | "multiple" | "add_ons";
  required: boolean;
  min?: number;
  max?: number;
  options: { name: string; price: number }[];
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  disabled?: boolean;
}

export function ProductModal({ open, onOpenChange, product, disabled }: Props) {
  const { addItem } = useCart();
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [observations, setObservations] = useState("");

  if (!product) return null;

  const groups = (product.option_groups as unknown as OptionGroup[]) || [];
  const isOnSale = product.is_on_sale && product.sale_price != null;
  const basePrice = isOnSale ? product.sale_price! : product.price;

  const optionsPrice = Object.entries(selections).reduce((sum, [groupName, selected]) => {
    const group = groups.find((g) => g.name === groupName);
    if (!group) return sum;
    return sum + selected.reduce((s, optName) => {
      const opt = group.options.find((o) => o.name === optName);
      return s + (opt?.price || 0);
    }, 0);
  }, 0);

  const totalPrice = (basePrice + optionsPrice) * quantity;

  const handleAdd = () => {
    const cartOptions: CartItemOption[] = [];
    Object.entries(selections).forEach(([groupName, selected]) => {
      const group = groups.find((g) => g.name === groupName);
      if (!group) return;
      selected.forEach((optName) => {
        const opt = group.options.find((o) => o.name === optName);
        cartOptions.push({ groupName, name: optName, price: opt?.price || 0 });
      });
    });

    addItem({
      productId: product.id,
      name: product.name,
      price: basePrice,
      quantity,
      image_url: product.image_url,
      options: cartOptions,
      notes: observations.trim() || undefined,
    });

    setQuantity(1);
    setSelections({});
    setObservations("");
    onOpenChange(false);
  };

  const canAdd = groups.filter((g) => g.required).every((g) => {
    const sel = selections[g.name] || [];
    return sel.length >= (g.min || 1);
  });

  const handleSingleSelect = (groupName: string, value: string) => {
    setSelections((prev) => ({ ...prev, [groupName]: [value] }));
  };

  const handleMultiToggle = (groupName: string, optName: string, max?: number) => {
    setSelections((prev) => {
      const current = prev[groupName] || [];
      if (current.includes(optName)) {
        return { ...prev, [groupName]: current.filter((n) => n !== optName) };
      }
      if (max && current.length >= max) return prev;
      return { ...prev, [groupName]: [...current, optName] };
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-full sm:w-[95vw] max-w-2xl max-h-[100dvh] sm:max-h-[90vh] h-full sm:h-auto p-0 overflow-hidden fixed top-auto bottom-0 left-0 right-0 translate-x-0 translate-y-0 sm:top-[50%] sm:left-[50%] sm:right-auto sm:bottom-auto sm:translate-x-[-50%] sm:translate-y-[-50%] rounded-t-2xl sm:rounded-lg flex flex-col data-[state=open]:slide-in-from-bottom-[100%] data-[state=closed]:slide-out-to-bottom-[100%] data-[state=open]:sm:slide-in-from-bottom-0 data-[state=closed]:sm:slide-out-to-bottom-0 data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-left-0 data-[state=open]:sm:slide-in-from-left-1/2 data-[state=closed]:sm:slide-out-to-left-1/2 data-[state=open]:sm:slide-in-from-top-[48%] data-[state=closed]:sm:slide-out-to-top-[48%]">
        <div className="flex-1 overflow-auto">
          {product.image_url && (
            <div className="relative w-full h-48 sm:h-64 overflow-hidden shrink-0">
              <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
              {isOnSale && (
                <div className="absolute top-4 left-4 bg-red-600 text-white rounded-lg px-3 py-1.5 flex items-center gap-1.5 shadow-md">
                  <Percent className="h-4 w-4" />
                  <span className="text-sm font-semibold uppercase">Oferta Especial</span>
                </div>
              )}
            </div>
          )}
          <div className="p-6 space-y-6">
            <div>
              <DialogHeader>
                <DialogTitle className="text-2xl font-bold">{product.name}</DialogTitle>
              </DialogHeader>
              {product.description && (
                <p className="text-gray-600 mt-2">{product.description}</p>
              )}
              <div className="flex items-baseline gap-3 mt-3">
                <span className="text-2xl font-bold text-green-700">{fmt(basePrice)}</span>
                {isOnSale && (
                  <span className="text-sm line-through text-red-500">{fmt(product.price)}</span>
                )}
              </div>
            </div>

            {groups.map((group) => (
              <div key={group.name} className="space-y-3">
                <Separator />
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-lg">{group.name}</h4>
                  <div className="flex gap-1">
                    {group.required && <Badge variant="destructive" className="text-xs">Obrigatório</Badge>}
                    {group.type !== "single" && group.max && (
                      <Badge variant="outline" className="text-xs">Máx: {group.max}</Badge>
                    )}
                  </div>
                </div>

                {group.type === "single" ? (
                  <RadioGroup value={(selections[group.name] || [])[0] || ""} onValueChange={(v) => handleSingleSelect(group.name, v)}>
                    {group.options.map((opt) => {
                      const isSelected = (selections[group.name] || [])[0] === opt.name;
                      return (
                        <div key={opt.name} className={`flex items-center justify-between p-4 rounded-lg border-2 transition-colors cursor-pointer ${isSelected ? "border-orange-500 bg-orange-50" : "border-gray-200 hover:border-orange-300"}`}>
                          <div className="flex items-center gap-2">
                            <RadioGroupItem value={opt.name} id={`${group.name}-${opt.name}`} />
                            <Label htmlFor={`${group.name}-${opt.name}`} className="font-normal cursor-pointer">{opt.name}</Label>
                          </div>
                          {opt.price > 0 && <span className="text-sm font-medium text-green-700">+{fmt(opt.price)}</span>}
                        </div>
                      );
                    })}
                  </RadioGroup>
                ) : (
                  <div className="space-y-2">
                    {group.options.map((opt) => {
                      const checked = (selections[group.name] || []).includes(opt.name);
                      return (
                        <div key={opt.name} className={`flex items-center justify-between p-4 rounded-lg border-2 transition-colors ${checked ? "border-orange-500 bg-orange-50" : "border-gray-200"}`}>
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`${group.name}-${opt.name}`}
                              checked={checked}
                              onCheckedChange={() => handleMultiToggle(group.name, opt.name, group.max)}
                            />
                            <Label htmlFor={`${group.name}-${opt.name}`} className="font-normal cursor-pointer">{opt.name}</Label>
                          </div>
                          {opt.price > 0 && <span className="text-sm font-medium text-green-700">+{fmt(opt.price)}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            <div>
              <Separator className="mb-4" />
              <Label className="text-sm font-medium">Observações</Label>
              <Textarea
                placeholder="Ex: sem cebola, bem passado..."
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                className="mt-1.5 resize-none"
                rows={3}
              />
            </div>
          </div>
        </div>

        <div className="px-6 pb-6 pt-4 border-t space-y-4 mt-auto shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm text-gray-600">Quantidade</Label>
              <div className="flex items-center gap-2 mt-1">
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="font-medium w-8 text-center">{quantity}</span>
                <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setQuantity((q) => q + 1)}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="text-right">
              <Label className="text-sm text-gray-600">Total</Label>
              <p className="text-2xl font-bold text-green-700">{fmt(totalPrice)}</p>
            </div>
          </div>
          <Button
            onClick={handleAdd}
            disabled={!canAdd || disabled}
            className="w-full h-12 text-lg font-semibold bg-orange-600 hover:bg-orange-700 border-0"
          >
            {disabled ? "Restaurante fechado" : "Adicionar ao Carrinho"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
