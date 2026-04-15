import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, UtensilsCrossed } from "lucide-react";
import type { Product } from "@/hooks/useProducts";
import type { Category } from "@/hooks/useCategories";
import { isSaleActiveToday } from "@/lib/sale-utils";

interface Props {
  products: Product[];
  categories: Category[];
  onAdd: (product: Product) => void;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export function POSProductGrid({ products, categories, onAdd }: Props) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string | null>(null);

  const filtered = useMemo(() => {
    let list = products.filter((p) => p.is_active && !p.is_paused);
    if (catFilter) list = list.filter((p) => p.category_id === catFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(q));
    }
    return list;
  }, [products, catFilter, search]);

  const activeCategories = categories.filter((c) => c.is_active);

  return (
    <div className="flex flex-col h-full">
      {/* Search */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar produto..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Category filter */}
      <div className="flex gap-2 mb-3 overflow-x-auto pb-1 scrollbar-hide">
        <Badge
          variant={catFilter === null ? "default" : "outline"}
          className="cursor-pointer shrink-0"
          onClick={() => setCatFilter(null)}
        >
          Todos
        </Badge>
        {activeCategories.map((c) => (
          <Badge
            key={c.id}
            variant={catFilter === c.id ? "default" : "outline"}
            className="cursor-pointer shrink-0"
            onClick={() => setCatFilter(c.id)}
          >
            {c.name}
          </Badge>
        ))}
      </div>

      {/* Product grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5 overflow-y-auto flex-1 content-start">
        {filtered.map((product) => {
          const onSale = isSaleActiveToday(product as any);
          const price = onSale && product.sale_price ? product.sale_price : product.price;
          const paused = product.stock_enabled && (product.stock_quantity ?? 0) <= 0;

          return (
            <button
              key={product.id}
              disabled={paused}
              onClick={() => onAdd(product)}
              className="relative flex items-center gap-2 p-1.5 rounded-lg border border-border/60 bg-card hover:border-primary/50 hover:shadow-sm transition-all text-left disabled:opacity-40 disabled:cursor-not-allowed h-fit"
            >
              {onSale && (
                <span className="absolute top-0.5 right-0.5 bg-destructive text-destructive-foreground text-[8px] font-bold px-1 py-0.5 rounded-full leading-none z-10">
                  %
                </span>
              )}
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-10 w-10 rounded-md object-cover shrink-0"
                />
              ) : (
                <div className="h-10 w-10 rounded-md bg-muted flex items-center justify-center shrink-0">
                  <UtensilsCrossed className="h-4 w-4 text-muted-foreground/50" />
                </div>
              )}
              <div className="flex flex-col min-w-0">
                <span className="text-[11px] font-medium leading-tight line-clamp-2">{product.name}</span>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className="text-[11px] font-bold text-primary">{fmt(price)}</span>
                  {onSale && product.sale_price && (
                    <span className="text-[9px] text-muted-foreground line-through">{fmt(product.price)}</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-full text-center py-8 text-muted-foreground text-sm">
            Nenhum produto encontrado
          </div>
        )}
      </div>
    </div>
  );
}
