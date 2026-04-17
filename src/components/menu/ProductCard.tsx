import { memo } from "react";
import { Badge } from "@/components/ui/badge";
import { Percent, Package, Sparkles } from "lucide-react";
import type { Product } from "@/hooks/useProducts";
import { isSaleActiveToday } from "@/lib/sale-utils";
import { useMenuTheme } from "@/contexts/MenuThemeContext";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const isNewProduct = (createdAt?: string | null) => {
  if (!createdAt) return false;
  const created = new Date(createdAt).getTime();
  if (isNaN(created)) return false;
  return Date.now() - created <= SEVEN_DAYS_MS;
};

interface Props {
  product: Product;
  onClick: () => void;
  variant?: "card" | "list";
  disabled?: boolean;
  priority?: boolean;
}

function ProductCardImpl({ product, onClick, variant = "card", disabled, priority }: Props) {
  const { primaryColor, secondaryColor, saleBadgeUseSecondaryColor } = useMenuTheme();
  const saleBadgeColor = saleBadgeUseSecondaryColor ? secondaryColor : null;
  const isOnSale = isSaleActiveToday(product);
  const isCombo = !!(product as any).is_combo;
  const isNew = !isOnSale && !isCombo && isNewProduct((product as any).created_at);
  const outOfStock = product.stock_enabled && (product.stock_quantity ?? 0) <= 0;
  const imgLoading = priority ? "eager" : "lazy";
  const imgFetchPriority = (priority ? "high" : "low") as "high" | "low";

  if (variant === "list") {
    return (
      <div
        className={`group flex gap-3 bg-white rounded-lg border border-gray-200 p-4 cursor-pointer transition-all duration-300 hover:border-gray-400 hover:shadow-md ${outOfStock ? "opacity-50 pointer-events-none" : ""}`}
        onClick={onClick}
      >
        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <h3
              className="font-semibold text-gray-800 text-base line-clamp-2 transition-colors duration-200"
              style={{ "--hover-color": primaryColor } as React.CSSProperties}
              onMouseEnter={(e) => { (e.currentTarget.style.color = primaryColor); }}
              onMouseLeave={(e) => { (e.currentTarget.style.color = ""); }}
            >
              {product.name}
            </h3>
            {product.description && (
              <p className="text-sm text-gray-500 line-clamp-2 mt-0.5 leading-relaxed">{product.description}</p>
            )}
          </div>
          <div className="mt-2 flex items-center gap-2">
            {isOnSale ? (
              <>
                <span className="text-sm line-through text-red-500">{fmt(product.price)}</span>
                <span className="font-bold text-base text-green-700">{fmt(product.sale_price!)}</span>
              </>
            ) : (
              <span className="font-bold text-base text-green-700">{fmt(product.price)}</span>
            )}
          </div>
        </div>
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 rounded-lg overflow-hidden">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt={product.name}
              loading={imgLoading}
              decoding="async"
              {...({ fetchpriority: imgFetchPriority } as any)}
              width={112}
              height={112}
              sizes="112px"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full bg-gray-100 flex items-center justify-center">
              <span className="text-2xl">🍽️</span>
            </div>
          )}
          {isOnSale && (
            <div
              className={`absolute top-1 left-1 text-white rounded-md px-1.5 py-0.5 flex items-center gap-0.5 shadow ${saleBadgeColor ? "" : "bg-red-600"}`}
              style={saleBadgeColor ? { backgroundColor: saleBadgeColor } : undefined}
            >
              <Percent className="h-2.5 w-2.5" />
              <span className="text-[10px] font-bold uppercase">Oferta</span>
            </div>
          )}
          {isCombo && !isOnSale && (
            <div
              className="absolute top-1 left-1 text-white rounded-md px-1.5 py-0.5 flex items-center gap-0.5 shadow"
              style={{ backgroundColor: primaryColor }}
            >
              <Package className="h-2.5 w-2.5" />
              <span className="text-[10px] font-bold uppercase">Combo</span>
            </div>
          )}
          {isNew && (
            <div
              className="absolute top-1 left-1 text-white rounded-md px-1.5 py-0.5 flex items-center gap-0.5 shadow"
              style={{ backgroundColor: secondaryColor }}
            >
              <Sparkles className="h-2.5 w-2.5" />
              <span className="text-[10px] font-bold uppercase">Novo</span>
            </div>
          )}
          {outOfStock && (
            <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
              <Badge variant="destructive" className="text-[10px]">Esgotado</Badge>
            </div>
          )}
        </div>
      </div>
    );
  }

  // variant === "card"
  return (
    <div
      className={`group bg-white rounded-lg border border-gray-200 overflow-hidden cursor-pointer transition-all duration-300 hover:shadow-xl hover:-translate-y-1 ${outOfStock ? "opacity-50 pointer-events-none" : ""}`}
      onClick={onClick}
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={product.name}
            loading={imgLoading}
            decoding="async"
            {...({ fetchpriority: imgFetchPriority } as any)}
            width={400}
            height={300}
            sizes="(max-width: 768px) 288px, 400px"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full bg-gray-100 flex items-center justify-center">
            <span className="text-3xl">🍽️</span>
          </div>
        )}
        {isOnSale && (
          <div
            className={`absolute top-1.5 left-1.5 text-white rounded-lg px-2.5 py-1 flex items-center gap-1 shadow-md ${saleBadgeColor ? "" : "bg-red-600"}`}
            style={saleBadgeColor ? { backgroundColor: saleBadgeColor } : undefined}
          >
            <Percent className="h-3 w-3" />
            <span className="text-xs font-semibold uppercase">Oferta</span>
          </div>
        )}
        {isCombo && !isOnSale && (
          <div
            className="absolute top-1.5 left-1.5 text-white rounded-lg px-2.5 py-1 flex items-center gap-1 shadow-md"
            style={{ backgroundColor: primaryColor }}
          >
            <Package className="h-3 w-3" />
            <span className="text-xs font-semibold uppercase">Combo</span>
          </div>
        )}
        {isNew && (
          <div
            className="absolute top-1.5 left-1.5 text-white rounded-lg px-2.5 py-1 flex items-center gap-1 shadow-md"
            style={{ backgroundColor: secondaryColor }}
          >
            <Sparkles className="h-3 w-3" />
            <span className="text-xs font-semibold uppercase">Novo</span>
          </div>
        )}
        {outOfStock && (
          <div className="absolute inset-0 bg-white/60 flex items-center justify-center">
            <Badge variant="destructive">Esgotado</Badge>
          </div>
        )}
      </div>
      <div className="p-3 md:p-4">
        <h3 className="font-bold text-base md:text-lg text-gray-900 mb-1.5 line-clamp-2">{product.name}</h3>
        {product.description && (
          <p className="text-xs md:text-sm text-gray-600 line-clamp-2 mb-2">{product.description}</p>
        )}
        <div className="flex items-baseline justify-between">
          {isOnSale ? (
            <>
              <span className="text-lg md:text-xl font-bold text-green-700">{fmt(product.sale_price!)}</span>
              <span className="text-sm line-through text-red-500">{fmt(product.price)}</span>
            </>
          ) : (
            <span className="text-lg md:text-xl font-bold text-green-700">{fmt(product.price)}</span>
          )}
        </div>
      </div>
    </div>
  );
}

export const ProductCard = memo(ProductCardImpl, (prev, next) => {
  if (prev.onClick !== next.onClick && prev.product.id !== next.product.id) return false;
  if (prev.disabled !== next.disabled) return false;
  if (prev.priority !== next.priority) return false;
  if (prev.variant !== next.variant) return false;
  const a = prev.product;
  const b = next.product;
  return (
    a.id === b.id &&
    a.name === b.name &&
    a.description === b.description &&
    a.image_url === b.image_url &&
    a.price === b.price &&
    a.sale_price === b.sale_price &&
    a.is_on_sale === b.is_on_sale &&
    a.sale_always_active === b.sale_always_active &&
    a.is_featured === b.is_featured &&
    a.is_paused === b.is_paused &&
    (a as any).is_combo === (b as any).is_combo &&
    a.stock_enabled === b.stock_enabled &&
    a.stock_quantity === b.stock_quantity &&
    a.category_id === b.category_id &&
    (a as any).created_at === (b as any).created_at
  );
});
