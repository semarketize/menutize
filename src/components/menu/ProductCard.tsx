import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Star, Tag } from "lucide-react";
import type { Product } from "@/hooks/useProducts";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface Props {
  product: Product;
  onClick: () => void;
}

export function ProductCard({ product, onClick }: Props) {
  const isOnSale = product.is_on_sale && product.sale_price != null;
  const outOfStock = product.stock_enabled && (product.stock_quantity ?? 0) <= 0;

  return (
    <Card
      className={`overflow-hidden cursor-pointer transition-shadow hover:shadow-md ${outOfStock ? "opacity-50 pointer-events-none" : ""}`}
      onClick={onClick}
    >
      {product.image_url ? (
        <div className="relative h-36 overflow-hidden">
          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
          {product.is_featured && (
            <Badge className="absolute top-2 left-2 bg-warning text-warning-foreground gap-1">
              <Star className="h-3 w-3 fill-current" /> Destaque
            </Badge>
          )}
          {isOnSale && (
            <Badge className="absolute top-2 right-2 bg-primary text-primary-foreground gap-1">
              <Tag className="h-3 w-3" /> Promo
            </Badge>
          )}
          {outOfStock && (
            <div className="absolute inset-0 bg-background/60 flex items-center justify-center">
              <Badge variant="destructive">Esgotado</Badge>
            </div>
          )}
        </div>
      ) : (
        <div className="relative h-24 bg-muted flex items-center justify-center">
          <span className="text-3xl">🍽️</span>
          {product.is_featured && (
            <Badge className="absolute top-2 left-2 bg-warning text-warning-foreground gap-1">
              <Star className="h-3 w-3 fill-current" /> Destaque
            </Badge>
          )}
        </div>
      )}
      <div className="p-3">
        <h3 className="font-semibold text-sm truncate">{product.name}</h3>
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
            <span className="font-bold">{fmt(product.price)}</span>
          )}
        </div>
      </div>
    </Card>
  );
}
