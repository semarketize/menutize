import { Badge } from "@/components/ui/badge";
import { Percent } from "lucide-react";
import type { Product } from "@/hooks/useProducts";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface Props {
  product: Product;
  onClick: () => void;
  variant?: "card" | "list";
  disabled?: boolean;
}

export function ProductCard({ product, onClick, variant = "card", disabled }: Props) {
  const isOnSale = product.is_on_sale && product.sale_price != null;
  const outOfStock = product.stock_enabled && (product.stock_quantity ?? 0) <= 0;

  if (variant === "list") {
    return (
      <div
        className={`flex gap-3 bg-white rounded-xl border border-border/60 p-3 cursor-pointer transition-all duration-200 hover:shadow-md hover:border-primary/30 ${outOfStock ? "opacity-50 pointer-events-none" : ""}`}
        onClick={onClick}
      >
        <div className="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-sm text-foreground truncate">{product.name}</h3>
            {product.description && (
              <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5 leading-relaxed">{product.description}</p>
            )}
          </div>
          <div className="mt-2 flex items-center gap-2">
            {isOnSale ? (
              <>
                <span className="text-xs line-through text-muted-foreground">{fmt(product.price)}</span>
                <span className="font-bold text-sm text-primary">{fmt(product.sale_price!)}</span>
              </>
            ) : (
              <span className="font-bold text-sm text-foreground">{fmt(product.price)}</span>
            )}
          </div>
        </div>
        <div className="relative h-20 w-20 shrink-0 rounded-lg overflow-hidden">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-muted flex items-center justify-center">
              <span className="text-2xl">🍽️</span>
            </div>
          )}
          {isOnSale && (
            <div className="absolute top-1 left-1 bg-primary text-primary-foreground rounded-md px-1.5 py-0.5 flex items-center gap-0.5">
              <Percent className="h-2.5 w-2.5" />
              <span className="text-[10px] font-bold">OFERTA</span>
            </div>
          )}
          {outOfStock && (
            <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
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
      className={`bg-white rounded-xl border border-border/60 overflow-hidden cursor-pointer transition-all duration-200 hover:shadow-lg hover:border-primary/30 ${outOfStock ? "opacity-50 pointer-events-none" : ""}`}
      onClick={onClick}
    >
      <div className="relative h-36 overflow-hidden">
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-muted flex items-center justify-center">
            <span className="text-3xl">🍽️</span>
          </div>
        )}
        {isOnSale && (
          <div className="absolute top-2 left-2 bg-primary text-primary-foreground rounded-lg px-2 py-1 flex items-center gap-1">
            <Percent className="h-3 w-3" />
            <span className="text-xs font-bold">OFERTA</span>
          </div>
        )}
        {outOfStock && (
          <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
            <Badge variant="destructive">Esgotado</Badge>
          </div>
        )}
      </div>
      <div className="p-3">
        <h3 className="font-bold text-sm text-foreground truncate">{product.name}</h3>
        {product.description && (
          <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{product.description}</p>
        )}
        <div className="mt-2 flex items-center gap-2">
          {isOnSale ? (
            <>
              <span className="text-xs line-through text-muted-foreground">{fmt(product.price)}</span>
              <span className="font-bold text-primary">{fmt(product.sale_price!)}</span>
            </>
          ) : (
            <span className="font-bold text-foreground">{fmt(product.price)}</span>
          )}
        </div>
      </div>
    </div>
  );
}
