import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Minus, Plus } from "lucide-react";
import type { Product, OptionGroup } from "@/hooks/useProducts";
import { isSaleActiveToday } from "@/lib/sale-utils";
import type { POSCartItem } from "./POSCart";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export interface POSCartOption {
  groupName: string;
  name: string;
  price: number;
}

export interface POSComboItem {
  groupName: string;
  productId: string;
  name: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  product: Product | null;
  onAdd: (item: POSCartItem) => void;
}

export function POSProductOptionsDialog({ open, onClose, product, onAdd }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [observations, setObservations] = useState("");

  useEffect(() => {
    if (open) {
      setQuantity(1);
      setSelections({});
      setObservations("");
    }
  }, [open]);

  if (!product) return null;

  const groups: OptionGroup[] = (product.option_groups as unknown as OptionGroup[]) || [];
  const hasOptions = groups.length > 0;

  const isOnSale = isSaleActiveToday(product);
  const basePrice = isOnSale && product.sale_price ? product.sale_price : product.price;

  const optionsPrice = Object.entries(selections).reduce((sum, [groupName]) => {
    const group = groups.find((g) => g.name === groupName);
    if (!group) return sum;
    return sum + (selections[groupName] || []).reduce((s, optName) => {
      const opt = group.options.find((o) => o.name === optName);
      return s + (opt?.price || 0);
    }, 0);
  }, 0);

  const unitPrice = basePrice + optionsPrice;
  const totalPrice = unitPrice * quantity;

  const optionsValid = groups.filter((g) => g.required).every((g) => {
    const sel = selections[g.name] || [];
    return sel.length >= (g.min || 1);
  });

  const handleSingleSelect = (groupName: string, value: string) => {
    setSelections((prev) => ({ ...prev, [groupName]: [value] }));
  };

  const handleMultiToggle = (groupName: string, optName: string, max?: number) => {
    setSelections((prev) => {
      const current = prev[groupName] || [];
      if (current.includes(optName)) return { ...prev, [groupName]: current.filter((n) => n !== optName) };
      if (max && current.length >= max) return prev;
      return { ...prev, [groupName]: [...current, optName] };
    });
  };

  const handleAdd = () => {
    const cartOptions: POSCartOption[] = [];
    Object.entries(selections).forEach(([groupName, selected]) => {
      const group = groups.find((g) => g.name === groupName);
      if (!group) return;
      selected.forEach((optName) => {
        const opt = group.options.find((o) => o.name === optName);
        cartOptions.push({ groupName, name: optName, price: opt?.price || 0 });
      });
    });

    onAdd({
      id: crypto.randomUUID(),
      product_id: product.id,
      name: product.name,
      price: unitPrice,
      quantity,
      image_url: product.image_url,
      options: cartOptions,
      notes: observations.trim() || undefined,
    });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{product.name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-bold text-primary">{fmt(basePrice)}</span>
            {isOnSale && <span className="text-sm line-through text-destructive">{fmt(product.price)}</span>}
          </div>

          {groups.map((group) => (
            <div key={group.name} className="space-y-2">
              <Separator />
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">{group.name}</h4>
                <div className="flex gap-1">
                  {group.required && <Badge variant="destructive" className="text-[10px]">Obrigatório</Badge>}
                  {group.type !== "single" && group.max && (
                    <Badge variant="outline" className="text-[10px]">Máx: {group.max}</Badge>
                  )}
                </div>
              </div>

              {group.type === "single" ? (
                <RadioGroup
                  value={(selections[group.name] || [])[0] || ""}
                  onValueChange={(v) => handleSingleSelect(group.name, v)}
                >
                  {group.options.map((opt) => (
                    <div key={opt.name} className="flex items-center justify-between p-2 rounded-md border hover:bg-accent/50 transition-colors">
                      <div className="flex items-center gap-2">
                        <RadioGroupItem value={opt.name} id={`pos-${group.name}-${opt.name}`} />
                        <Label htmlFor={`pos-${group.name}-${opt.name}`} className="font-normal cursor-pointer text-sm">
                          {opt.name}
                        </Label>
                      </div>
                      {opt.price > 0 && <span className="text-xs font-medium text-primary">+{fmt(opt.price)}</span>}
                    </div>
                  ))}
                </RadioGroup>
              ) : (
                <div className="space-y-1">
                  {group.options.map((opt) => {
                    const checked = (selections[group.name] || []).includes(opt.name);
                    return (
                      <div key={opt.name} className="flex items-center justify-between p-2 rounded-md border hover:bg-accent/50 transition-colors">
                        <div className="flex items-center gap-2">
                          <Checkbox
                            id={`pos-${group.name}-${opt.name}`}
                            checked={checked}
                            onCheckedChange={() => handleMultiToggle(group.name, opt.name, group.max)}
                          />
                          <Label htmlFor={`pos-${group.name}-${opt.name}`} className="font-normal cursor-pointer text-sm">
                            {opt.name}
                          </Label>
                        </div>
                        {opt.price > 0 && <span className="text-xs font-medium text-primary">+{fmt(opt.price)}</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}

          <div>
            <Separator className="mb-2" />
            <Label className="text-sm">Observações</Label>
            <Textarea
              placeholder="Ex: sem cebola..."
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              className="mt-1 resize-none"
              rows={2}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setQuantity((q) => Math.max(1, q - 1))}>
                <Minus className="h-3 w-3" />
              </Button>
              <span className="font-medium w-6 text-center">{quantity}</span>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setQuantity((q) => q + 1)}>
                <Plus className="h-3 w-3" />
              </Button>
            </div>
            <span className="text-lg font-bold">{fmt(totalPrice)}</span>
          </div>

          <Button className="w-full" disabled={!optionsValid} onClick={handleAdd}>
            Adicionar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
