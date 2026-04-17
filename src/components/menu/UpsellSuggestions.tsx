import { useState } from "react";
import { useParams } from "react-router-dom";
import { Sparkles, Plus } from "lucide-react";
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

  if (suggestions.length === 0) return null;

  const handleAdd = (product: Product) => {
    if (hasOptions(product)) {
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
            return (
              <div
                key={product.id}
                className="shrink-0 w-[140px] snap-start rounded-lg border border-border bg-card overflow-hidden flex flex-col"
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
                  <button
                    type="button"
                    onClick={() => handleAdd(product)}
                    aria-label={`Adicionar ${product.name}`}
                    className="absolute bottom-1.5 right-1.5 h-8 w-8 rounded-full flex items-center justify-center text-white shadow-md transition-transform active:scale-90"
                    style={{ backgroundColor: primaryColor }}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="p-2 space-y-0.5">
                  <p className="text-xs font-medium text-foreground line-clamp-2 leading-tight min-h-[2rem]">
                    {product.name}
                  </p>
                  <p className="text-sm font-bold text-green-700">{fmt(price)}</p>
                </div>
              </div>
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
