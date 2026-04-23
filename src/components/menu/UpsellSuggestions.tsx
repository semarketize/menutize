import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { useCart } from "@/contexts/CartContext";
import { useUpsellSuggestions } from "@/hooks/useUpsellSuggestions";
import { useMenuTheme } from "@/contexts/MenuThemeContext";
import { ProductModal } from "@/components/menu/ProductModal";
import type { Product, OptionGroup, ComboGroup } from "@/hooks/useProducts";
import type { Tables } from "@/integrations/supabase/types";

type Category = Tables<"categories">;

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface Props {
  /** Optional callback fired after the user adds an item (e.g. close cart sheet). */
  onAdded?: () => void;
  menuData?: {
    products: Product[];
    categories: Category[];
  } | null;
}

function hasOptions(p: Product): boolean {
  const og = (p.option_groups as unknown as OptionGroup[] | null) ?? [];
  const cg = (p.combo_groups as unknown as ComboGroup[] | null) ?? [];
  return (Array.isArray(og) && og.length > 0) || (Array.isArray(cg) && cg.length > 0);
}

export function UpsellSuggestions({ onAdded, menuData }: Props) {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const { items, addItem } = useCart();
  const { primaryColor } = useMenuTheme();
  const suggestions = useUpsellSuggestions(slugOrId, items, menuData);
  const [modalProduct, setModalProduct] = useState<Product | null>(null);
  // Track item count when modal opens; if it grows after closing, fire onAdded.
  const itemCountAtOpenRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const maxScroll = el.scrollWidth - el.clientWidth;
      setAtEnd(maxScroll <= 0 || el.scrollLeft >= maxScroll - 4);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro.disconnect();
    };
  }, [suggestions.length]);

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
        <div className="px-1">
          <h3 className="text-sm font-semibold text-foreground">Sugestões para você:</h3>
        </div>
        <div className="relative">
          <div
            ref={scrollRef}
            className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1 snap-x snap-mandatory"
            style={{ scrollbarWidth: "none" }}
          >
          {suggestions.map(({ product, isOnSale }) => {
            const price = isOnSale && product.sale_price != null ? product.sale_price : product.price;
            const needsOptions = hasOptions(product);
            const ariaLabel = needsOptions
              ? `Escolher opções de ${product.name}`
              : `Adicionar ${product.name}`;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => handleAdd(product)}
                aria-label={ariaLabel}
                className="shrink-0 w-[160px] snap-start rounded-lg border border-border bg-card overflow-hidden flex flex-col text-left transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                </div>
                <div className="p-2.5 space-y-1.5">
                  <p className="text-xs font-medium text-foreground line-clamp-2 leading-snug min-h-[2.25rem]">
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
                  <span
                    aria-hidden="true"
                    className="pointer-events-none mt-1 flex h-8 w-full items-center justify-center rounded-md text-xs font-semibold text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Adicionar
                  </span>
                </div>
              </button>
            );
          })}
          </div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-0 top-0 bottom-2 w-10 bg-gradient-to-l from-background to-transparent transition-opacity duration-200 ${atEnd ? "opacity-0" : "opacity-100"}`}
          />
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
