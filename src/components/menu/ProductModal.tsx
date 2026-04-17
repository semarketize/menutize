import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Minus, Plus, Percent, Package } from "lucide-react";
import { useCart, type CartItem, type CartItemOption, type ComboCartItem } from "@/contexts/CartContext";
import type { Product, OptionGroup, ComboGroup } from "@/hooks/useProducts";
import { isSaleActiveToday } from "@/lib/sale-utils";
import { useMenuTheme, hexToRgb } from "@/contexts/MenuThemeContext";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  disabled?: boolean;
  viewOnly?: boolean;
  editingItem?: CartItem | null;
}

export function ProductModal({ open, onOpenChange, product, disabled, viewOnly, editingItem }: Props) {
  const { addItem, updateItem } = useCart();
  const { primaryColor } = useMenuTheme();
  const [quantity, setQuantity] = useState(1);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [comboSelections, setComboSelections] = useState<Record<string, string[]>>({});
  const [observations, setObservations] = useState("");
  const [swipeY, setSwipeY] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const touchStartY = useRef(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isEditing = !!editingItem;

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setQuantity(editingItem.quantity);
      setObservations(editingItem.notes || "");
      const sel: Record<string, string[]> = {};
      editingItem.options.forEach((o) => {
        if (!sel[o.groupName]) sel[o.groupName] = [];
        sel[o.groupName].push(o.name);
      });
      setSelections(sel);
      const cSel: Record<string, string[]> = {};
      editingItem.comboItems?.forEach((c) => {
        if (!cSel[c.groupName]) cSel[c.groupName] = [];
        cSel[c.groupName].push(c.productId);
      });
      setComboSelections(cSel);
    } else {
      setQuantity(1);
      setSelections({});
      setComboSelections({});
      setObservations("");
    }
  }, [open, editingItem]);

  const groups = product ? (product.option_groups as unknown as OptionGroup[]) || [] : [];
  const comboGroups = product ? (product.combo_groups as unknown as ComboGroup[]) || [] : [];
  const isCombo = product?.is_combo && comboGroups.length > 0;
  const comboProductIds = comboGroups.flatMap((g) => g.product_ids);

  const { data: comboProducts } = useQuery({
    queryKey: ["combo-products", comboProductIds],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("id, name, price, image_url")
        .in("id", comboProductIds);
      return data || [];
    },
    enabled: !!isCombo && comboProductIds.length > 0,
  });

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const scrollEl = scrollRef.current;
    if (scrollEl && scrollEl.scrollTop > 0) return;
    touchStartY.current = e.touches[0].clientY;
    setIsSwiping(true);
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isSwiping) return;
    const delta = e.touches[0].clientY - touchStartY.current;
    if (delta > 0) setSwipeY(delta);
  }, [isSwiping]);

  const handleTouchEnd = useCallback(() => {
    if (swipeY > 120) onOpenChange(false);
    setSwipeY(0);
    setIsSwiping(false);
  }, [swipeY, onOpenChange]);

  if (!product) return null;

  const isOnSale = isSaleActiveToday(product);
  const basePrice = isOnSale ? product.sale_price! : product.price;

  const optionsPrice = Object.entries(selections).reduce((sum, [groupName]) => {
    const group = groups.find((g) => g.name === groupName);
    if (!group) return sum;
    return sum + (selections[groupName] || []).reduce((s, optName) => {
      const opt = group.options.find((o) => o.name === optName);
      return s + (opt?.price || 0);
    }, 0);
  }, 0);

  const totalPrice = (basePrice + optionsPrice) * quantity;

  const handleAdd = () => {
    if (viewOnly) return;
    const cartOptions: CartItemOption[] = [];
    Object.entries(selections).forEach(([groupName, selected]) => {
      const group = groups.find((g) => g.name === groupName);
      if (!group) return;
      selected.forEach((optName) => {
        const opt = group.options.find((o) => o.name === optName);
        cartOptions.push({ groupName, name: optName, price: opt?.price || 0 });
      });
    });

    const cartComboItems: ComboCartItem[] = [];
    if (isCombo) {
      Object.entries(comboSelections).forEach(([groupName, productIds]) => {
        productIds.forEach((pid) => {
          const p = comboProducts?.find((cp) => cp.id === pid);
          if (p) cartComboItems.push({ productId: p.id, name: p.name, groupName });
        });
      });
    }

    const itemData = {
      productId: product.id,
      name: product.name,
      price: basePrice,
      quantity,
      image_url: product.image_url,
      options: cartOptions,
      comboItems: cartComboItems.length > 0 ? cartComboItems : undefined,
      notes: observations.trim() || undefined,
    };

    if (isEditing && editingItem) {
      updateItem(editingItem.id, itemData);
    } else {
      addItem(itemData);
    }
    onOpenChange(false);
  };

  const optionsValid = groups.filter((g) => g.required).every((g) => {
    const sel = selections[g.name] || [];
    return sel.length >= (g.min || 1);
  });

  const combosValid = !isCombo || comboGroups.every((g) => {
    const sel = comboSelections[g.name] || [];
    return sel.length >= g.min;
  });

  const outOfStock = product.stock_enabled && (product.stock_quantity ?? 0) <= 0;
  const canAdd = optionsValid && combosValid && !outOfStock && !viewOnly;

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

  const handleComboToggle = (groupName: string, productId: string, max: number) => {
    setComboSelections((prev) => {
      const current = prev[groupName] || [];
      if (current.includes(productId)) return { ...prev, [groupName]: current.filter((id) => id !== productId) };
      if (current.length >= max) return prev;
      return { ...prev, [groupName]: [...current, productId] };
    });
  };

  const selectedBorder = primaryColor;
  const selectedBg = `rgba(${hexToRgb(primaryColor)}, 0.06)`;
  const hoverBorder = `rgba(${hexToRgb(primaryColor)}, 0.4)`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-full sm:w-[95vw] max-w-2xl max-h-[100dvh] sm:max-h-[90vh] h-full sm:h-auto p-0 overflow-hidden fixed top-auto bottom-0 left-0 right-0 translate-x-0 translate-y-0 sm:top-[50%] sm:left-[50%] sm:right-auto sm:bottom-auto sm:translate-x-[-50%] sm:translate-y-[-50%] rounded-t-2xl sm:rounded-lg flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:slide-in-from-bottom-[100%] data-[state=closed]:slide-out-to-bottom-[100%] data-[state=open]:sm:slide-in-from-bottom-2 data-[state=closed]:sm:slide-out-to-bottom-2 data-[state=open]:sm:zoom-in-95 data-[state=closed]:sm:zoom-out-95 data-[state=open]:slide-in-from-left-0 data-[state=closed]:slide-out-to-left-0 data-[state=open]:sm:slide-in-from-left-1/2 data-[state=closed]:sm:slide-out-to-left-1/2"
        style={swipeY > 0 ? { transform: `translateY(${swipeY}px)`, transition: isSwiping ? 'none' : 'transform 0.3s ease' } : undefined}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-gray-300" />
        </div>
        <div className="flex-1 overflow-auto" ref={scrollRef}>
          {product.image_url && (
            <div className="relative w-full h-48 sm:h-64 overflow-hidden shrink-0">
              <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
              {isOnSale && (
                <div className="absolute top-4 left-4 bg-red-600 text-white rounded-lg px-3 py-1.5 flex items-center gap-1.5 shadow-md">
                  <Percent className="h-4 w-4" />
                  <span className="text-sm font-semibold uppercase">Oferta Especial</span>
                </div>
              )}
              {isCombo && (
                <div
                  className="absolute top-4 right-4 text-white rounded-lg px-3 py-1.5 flex items-center gap-1.5 shadow-md"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Package className="h-4 w-4" />
                  <span className="text-sm font-semibold uppercase">Combo</span>
                </div>
              )}
            </div>
          )}
          <div className="p-6 space-y-6">
            <div>
              <DialogHeader>
                <DialogTitle className="text-2xl font-bold">{product.name}</DialogTitle>
              </DialogHeader>
              {product.description && <p className="text-gray-600 mt-2">{product.description}</p>}
              <div className="flex items-baseline gap-3 mt-3">
                <span className="text-2xl font-bold text-green-700">{fmt(basePrice)}</span>
                {isOnSale && <span className="text-sm line-through text-red-500">{fmt(product.price)}</span>}
              </div>
            </div>

            {!viewOnly && groups.map((group) => (
              <OptionGroupSection
                key={group.name}
                group={group}
                selections={selections}
                onSingleSelect={handleSingleSelect}
                onMultiToggle={handleMultiToggle}
                primaryColor={primaryColor}
                selectedBorder={selectedBorder}
                selectedBg={selectedBg}
                hoverBorder={hoverBorder}
              />
            ))}

            {!viewOnly && isCombo && comboGroups.map((group) => (
              <ComboGroupSection
                key={group.name}
                group={group}
                comboProducts={comboProducts || []}
                selections={comboSelections[group.name] || []}
                onToggle={(productId) => handleComboToggle(group.name, productId, group.max)}
                primaryColor={primaryColor}
                selectedBorder={selectedBorder}
                selectedBg={selectedBg}
                hoverBorder={hoverBorder}
              />
            ))}

            {!viewOnly && (
              <div>
                <Separator className="mb-4" />
                <Label className="text-sm font-medium">Observações</Label>
                <Textarea
                  placeholder="Ex: sem cebola, bem passado..."
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  className="mt-1.5 resize-none menu-focus-ring"
                  rows={3}
                />
              </div>
            )}
          </div>
        </div>

        {!viewOnly && (
          <div className="px-6 pb-6 pt-4 border-t space-y-4 mt-auto shrink-0">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm text-gray-600">Quantidade</Label>
                <div className="flex items-center gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="font-medium w-8 text-center">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => q + 1)}
                    className="h-8 w-8 inline-flex items-center justify-center rounded-md bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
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
              className="w-full h-12 text-lg font-semibold border-0 text-white"
              style={{ backgroundColor: primaryColor }}
              onMouseEnter={(e) => { e.currentTarget.style.filter = "brightness(0.9)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.filter = ""; }}
            >
              {outOfStock ? "Produto Esgotado" : disabled ? "Restaurante fechado" : isEditing ? "Salvar Alterações" : "Adicionar ao Carrinho"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function OptionGroupSection({
  group,
  selections,
  onSingleSelect,
  onMultiToggle,
  primaryColor,
  selectedBorder,
  selectedBg,
  hoverBorder,
}: {
  group: OptionGroup;
  selections: Record<string, string[]>;
  onSingleSelect: (groupName: string, value: string) => void;
  onMultiToggle: (groupName: string, optName: string, max?: number) => void;
  primaryColor: string;
  selectedBorder: string;
  selectedBg: string;
  hoverBorder: string;
}) {
  return (
    <div className="space-y-3">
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
        <RadioGroup value={(selections[group.name] || [])[0] || ""} onValueChange={(v) => onSingleSelect(group.name, v)}>
          {group.options.map((opt) => {
            const isSelected = (selections[group.name] || [])[0] === opt.name;
            return (
              <div
                key={opt.name}
                className="flex items-center justify-between p-3 rounded-lg border-2 transition-colors cursor-pointer"
                style={{
                  borderColor: isSelected ? selectedBorder : "#e5e7eb",
                  backgroundColor: isSelected ? selectedBg : undefined,
                }}
                onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.borderColor = hoverBorder; }}
                onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.borderColor = "#e5e7eb"; }}
              >
                <div className="flex items-center gap-3">
                  <span style={{ color: primaryColor }} className="inline-flex">
                    <RadioGroupItem value={opt.name} id={`${group.name}-${opt.name}`} />
                  </span>
                  {opt.image_url && <img src={opt.image_url} alt={opt.name} className="w-10 h-10 rounded-lg object-cover shrink-0" />}
                  <div>
                    <Label htmlFor={`${group.name}-${opt.name}`} className="font-normal cursor-pointer">{opt.name}</Label>
                    {opt.description && <p className="text-xs text-gray-500 mt-0.5">{opt.description}</p>}
                  </div>
                </div>
                {opt.price > 0 && <span className="text-sm font-medium text-green-700 shrink-0">+{fmt(opt.price)}</span>}
              </div>
            );
          })}
        </RadioGroup>
      ) : (
        <div className="space-y-2">
          {group.options.map((opt) => {
            const checked = (selections[group.name] || []).includes(opt.name);
            return (
              <div
                key={opt.name}
                className="flex items-center justify-between p-3 rounded-lg border-2 transition-colors"
                style={{
                  borderColor: checked ? selectedBorder : "#e5e7eb",
                  backgroundColor: checked ? selectedBg : undefined,
                }}
              >
                <div className="flex items-center gap-3">
                  <span style={{ color: primaryColor }} className="inline-flex">
                    <Checkbox
                      id={`${group.name}-${opt.name}`}
                      checked={checked}
                      onCheckedChange={() => onMultiToggle(group.name, opt.name, group.max)}
                    />
                  </span>
                  {opt.image_url && <img src={opt.image_url} alt={opt.name} className="w-10 h-10 rounded-lg object-cover shrink-0" />}
                  <div>
                    <Label htmlFor={`${group.name}-${opt.name}`} className="font-normal cursor-pointer">{opt.name}</Label>
                    {opt.description && <p className="text-xs text-gray-500 mt-0.5">{opt.description}</p>}
                  </div>
                </div>
                {opt.price > 0 && <span className="text-sm font-medium text-green-700 shrink-0">+{fmt(opt.price)}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ComboGroupSection({
  group,
  comboProducts,
  selections,
  onToggle,
  primaryColor,
  selectedBorder,
  selectedBg,
  hoverBorder,
}: {
  group: ComboGroup;
  comboProducts: { id: string; name: string; price: number; image_url: string | null }[];
  selections: string[];
  onToggle: (productId: string) => void;
  primaryColor: string;
  selectedBorder: string;
  selectedBg: string;
  hoverBorder: string;
}) {
  const groupProducts = comboProducts.filter((p) => group.product_ids.includes(p.id));

  return (
    <div className="space-y-3">
      <Separator />
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-lg flex items-center gap-2">
          <Package className="h-5 w-5" style={{ color: primaryColor }} />
          {group.name}
        </h4>
        <div className="flex gap-1">
          <Badge variant="destructive" className="text-xs">Obrigatório</Badge>
          <Badge variant="outline" className="text-xs">
            {group.min === group.max ? `Escolha ${group.min}` : `${group.min}-${group.max}`}
          </Badge>
        </div>
      </div>
      <div className="space-y-2">
        {groupProducts.map((p) => {
          const isSelected = selections.includes(p.id);
          return (
            <div
              key={p.id}
              onClick={() => onToggle(p.id)}
              className="flex items-center gap-3 p-3 rounded-lg border-2 transition-colors cursor-pointer"
              style={{
                borderColor: isSelected ? selectedBorder : "#e5e7eb",
                backgroundColor: isSelected ? selectedBg : undefined,
              }}
              onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.borderColor = hoverBorder; }}
              onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.borderColor = "#e5e7eb"; }}
            >
              <span style={{ color: primaryColor }} className="inline-flex">
                <Checkbox checked={isSelected} onCheckedChange={() => onToggle(p.id)} />
              </span>
              {p.image_url && <img src={p.image_url} alt={p.name} className="w-12 h-12 rounded-lg object-cover shrink-0" />}
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">{p.name}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
