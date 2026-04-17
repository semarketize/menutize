import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Sparkles, Plus, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/contexts/CartContext";
import { useUpsellSuggestions } from "@/hooks/useUpsellSuggestions";
import { useMenuTheme } from "@/contexts/MenuThemeContext";
import { ProductModal } from "@/components/menu/ProductModal";
import type { Product, OptionGroup, ComboGroup } from "@/hooks/useProducts";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface Props {
  /** Optional callback fired after the user adds an item (e.g. close cart sheet). */
  onAdded?: () => void;
}

function hasOptions(p: Product): boolean {
  const og = (p.option_groups as unknown as OptionGroup[] | null) ?? [];
  const cg = (p.combo_groups as unknown as ComboGroup[] | null) ?? [];
  return (Array.isArray(og) && og.length > 0) || (Array.isArray(cg) && cg.length > 0);
}

export function UpsellSuggestions({ onAdded }: Props) {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const { items, addItem } = useCart();
  const { primaryColor } = useMenuTheme();
  const suggestions = useUpsellSuggestions(slugOrId, items);
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  // Track item count when modal opens; if it grows after closing, fire onAdded.
  const itemCountAtOpenRef = useRef<number | null>(null);

  // Detect successful add via modal (item count increased while modal was open)
  useEffect(() => {
    if (modalProduct === null && itemCountAtOpenRef.current !== null) {
      if (items.length > itemCountAtOpenRef.current) {
        onAdded?.();
      }
      itemCountAtOpenRef.current = null;
    }
  }, [modalProduct, items.length, onAdded]);

  if (suggestions.length === 0) return null;

  const handleAdd = (product: Product) => {
    if (hasOptions(product)) {
      itemCountAtOpenRef.current = items.length;
      setModalProduct(product);
      return;
    }
    const price = product.is_on_sale && product.sale_price != null ? product.sale_price : product.price;
    addItem({
      productId: product.id,
      name: product.name,
      price,
      quantity: 1,
      image_url: product.image_url,
      options: [],
    });
    toast.success("Adicionado!", { duration: 1500 });
    onAdded?.();
  };

  return (
    <>
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 px-1">
          <Sparkles className="h-4 w-4" style={{ color: primaryColor }} />
          <h3 className="text-sm font-semibold text-foreground">Que tal adicionar?</h3>
        </div>
        <div
          className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x snap-mandatory"
          style={{ scrollbarWidth: "none" }}
        >
          {suggestions.map(({ product, isOnSale }) => {
            const price = isOnSale && product.sale_price != null ? product.sale_price : product.price;
            const needsOptions = hasOptions(product);
            const ActionIcon = needsOptions ? Settings2 : Plus;
            const ariaLabel = needsOptions
              ? `Escolher opções de ${product.name}`
              : `Adicionar ${product.name}`;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => handleAdd(product)}
                aria-label={ariaLabel}
                className="shrink-0 w-[140px] snap-start rounded-lg border border-border bg-card overflow-hidden flex flex-col text-left transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="relative aspect-square bg-muted">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-muted-foreground text-xs">
                      Sem imagem
                    </div>
                  )}
                  {isOnSale && (
                    <span className="absolute top-1.5 left-1.5 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-red-600 text-white">
                      Oferta
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-1.5 right-1.5 h-8 w-8 rounded-full flex items-center justify-center text-white shadow-md"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <ActionIcon className="h-4 w-4" />
                  </span>
                </div>
                <div className="p-2 space-y-0.5">
                  <p className="text-xs font-medium text-foreground line-clamp-2 leading-tight min-h-[2rem]">
                    {product.name}
                  </p>
                  <p className="text-sm font-bold text-green-700">
                    {needsOptions && (
                      <span className="text-[10px] font-normal text-muted-foreground mr-1">
                        A partir de
                      </span>
                    )}
                    {fmt(price)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <ProductModal
        open={!!modalProduct}
        onOpenChange={(v) => {
          if (!v) setModalProduct(null);
        }}
        product={modalProduct}
      />
    </>
  );
}
