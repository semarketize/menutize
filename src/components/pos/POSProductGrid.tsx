import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search } from "lucide-react";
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
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 overflow-y-auto flex-1">
        {filtered.map((product) => {
          const onSale = isSaleActiveToday(product as any);
          const price = onSale && product.sale_price ? product.sale_price : product.price;
          const paused = product.stock_enabled && (product.stock_quantity ?? 0) <= 0;

          return (
            <button
              key={product.id}
              disabled={paused}
              onClick={() => onAdd(product)}
              className="flex flex-col items-center p-2 rounded-lg border hover:bg-accent transition-colors text-center disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {product.image_url ? (
                <img
                  src={product.image_url}
                  alt={product.name}
                  className="h-16 w-16 rounded-md object-cover mb-1"
                />
              ) : (
                <div className="h-16 w-16 rounded-md bg-muted flex items-center justify-center mb-1">
                  <span className="text-xs text-muted-foreground">Sem img</span>
                </div>
              )}
              <span className="text-xs font-medium leading-tight line-clamp-2">{product.name}</span>
              <span className="text-xs font-bold text-primary mt-0.5">{fmt(price)}</span>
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
