import { useState, useRef, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { CartSidebar } from "@/components/menu/CartSidebar";
import { CategoryNav } from "@/components/menu/CategoryNav";
import { ProductCard } from "@/components/menu/ProductCard";
import { ProductModal } from "@/components/menu/ProductModal";
import { Loader2, MapPin, Clock, Search, AlertTriangle, Tag, ChevronRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { isRestaurantOpen } from "@/lib/restaurant-hours";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;
type Category = Tables<"categories">;
type Restaurant = Tables<"restaurants">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

function MenuContent() {
  const { orderType } = useCart();
  const { restaurantId } = useParams<{ restaurantId: string }>();
  const [activeCategory, setActiveCategory] = useState<string | null>("__all__");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const { data: restaurant, isLoading: loadingRestaurant } = useQuery({
    queryKey: ["public-restaurant", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("*")
        .eq("id", restaurantId!)
        .eq("is_active", true)
        .single();
      if (error) throw error;
      return data as Restaurant;
    },
    enabled: !!restaurantId,
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["public-categories", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .eq("is_active", true)
        .order("order_index");
      if (error) throw error;
      return data as Category[];
    },
    enabled: !!restaurantId,
  });

  const { data: products = [] } = useQuery({
    queryKey: ["public-products", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("restaurant_id", restaurantId!)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data as Product[];
    },
    enabled: !!restaurantId,
  });

  const handleCategoryClick = (id: string) => {
    setActiveCategory(id);
    if (id !== "__all__" && id !== "__featured__") {
      sectionRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Filter out paused products and apply search
  const availableProducts = products.filter((p) => !(p as any).is_paused);
  const filteredProducts = availableProducts.filter((p) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || (p.description?.toLowerCase().includes(q));
  });

  const featured = filteredProducts.filter((p) => p.is_featured);
  const uncategorized = filteredProducts.filter((p) => !p.category_id);
  const promoCount = products.filter((p) => p.is_on_sale).length;

  const showAll = activeCategory === "__all__";
  const showFeatured = activeCategory === "__featured__";

  const openStatus = restaurant ? isRestaurantOpen(
    restaurant.working_hours as any,
    restaurant.manually_closed
  ) : { open: true };
  const isClosed = !openStatus.open;

  if (loadingRestaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center menu-bg">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center menu-bg">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Restaurante não encontrado</h1>
          <p className="text-muted-foreground">Este cardápio não está disponível.</p>
        </div>
      </div>
    );
  }

  const themeVars = restaurant ? {
    "--theme-primary": (restaurant as any).theme_primary_color || "#ea580c",
    "--theme-secondary": (restaurant as any).theme_secondary_color || "#fb923c",
    "--theme-bg": (restaurant as any).theme_bg_color || "#fff7ed",
  } as React.CSSProperties : {};

  return (
    <div className="min-h-screen pb-24" style={{ background: `linear-gradient(135deg, ${(restaurant as any)?.theme_bg_color || "#fff7ed"} 0%, #fffbeb 50%, ${(restaurant as any)?.theme_bg_color || "#ffedd5"} 100%)`, ...themeVars }}>
      {/* Header / Banner */}
      <div className="relative">
        {restaurant.banner_url ? (
          <div className="h-44 sm:h-56 overflow-hidden">
            <img src={restaurant.banner_url} alt="" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
          </div>
        ) : (
          <div className="h-32 bg-gradient-to-r from-primary/20 to-primary/5" />
        )}

      {/* Closed badge */}
        {isClosed && (
          <div className="absolute top-3 right-3">
            <Badge variant="destructive" className="text-xs font-bold px-3 py-1">FECHADO</Badge>
          </div>
        )}

        {/* Promo badge */}
        {promoCount > 0 && (
          <div className="absolute top-3 left-3">
            <Badge className="bg-primary text-primary-foreground gap-1 px-3 py-1">
              <Tag className="h-3 w-3" /> {promoCount} promoções
            </Badge>
          </div>
        )}

        {/* Restaurant info overlay */}
        <div className="relative -mt-14 px-4 pb-4 flex items-end gap-4">
          {restaurant.logo_url ? (
            <img
              src={restaurant.logo_url}
              alt={restaurant.name}
              className="h-24 w-24 rounded-2xl border-4 border-white object-cover shadow-lg bg-white"
            />
          ) : (
            <div className="h-24 w-24 rounded-2xl border-4 border-white bg-primary flex items-center justify-center shadow-lg">
              <span className="text-3xl font-bold text-primary-foreground">{restaurant.name.charAt(0)}</span>
            </div>
          )}
          <div className="pb-2 flex-1 min-w-0">
            <h1 className="text-xl font-extrabold text-foreground">{restaurant.name}</h1>
            {restaurant.description && (
              <p className="text-sm text-muted-foreground truncate">{restaurant.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-muted-foreground">
              {restaurant.address && (
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {restaurant.address}</span>
              )}
              {orderType === "delivery" && restaurant.delivery_time_min && (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {restaurant.delivery_time_min}-{restaurant.delivery_time_max} min
                </span>
              )}
              {restaurant.minimum_order_value && restaurant.minimum_order_value > 0 && (
                <span className="font-medium text-primary">Pedido mín. {fmt(restaurant.minimum_order_value)}</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Category Nav */}
      {categories.length > 0 && (
        <CategoryNav categories={categories} activeId={activeCategory} onSelect={handleCategoryClick} />
      )}

      {/* Closed alert */}
      {isClosed && (
        <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl bg-yellow-50 border border-yellow-200 p-3">
          <AlertTriangle className="h-5 w-5 text-yellow-600 shrink-0 mt-0.5" />
          <p className="text-sm text-yellow-800">
            Estamos fechados no momento.{openStatus.nextOpen ? ` ${openStatus.nextOpen}.` : ""} Você pode visualizar o cardápio e fazer seu pedido quando abrirmos!
          </p>
        </div>
      )}

      {/* Search bar */}
      <div className="px-4 pt-4">
        <div className="relative max-w-5xl mx-auto">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar no cardápio..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 bg-white border-border/60 rounded-xl"
          />
        </div>
      </div>

      {/* Products */}
      <div className="px-4 py-6 space-y-8 max-w-5xl mx-auto">
        {/* Featured section */}
        {(showAll || showFeatured) && featured.length > 0 && (
          <section>
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-foreground mb-4 flex items-center gap-2">
              ⭐ Em Destaque
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} variant="card" onClick={() => setSelectedProduct(p)} disabled={isClosed} />
              ))}
            </div>
          </section>
        )}

        {/* By category */}
        {!showFeatured && categories.map((cat) => {
          if (!showAll && activeCategory !== cat.id) return null;
          const catProducts = filteredProducts.filter((p) => p.category_id === cat.id);
          if (catProducts.length === 0) return null;
          return (
            <section key={cat.id} ref={(el: HTMLDivElement | null) => { sectionRefs.current[cat.id] = el; }}>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-foreground mb-4 border-b border-border/50 pb-2">
                {cat.name}
              </h2>
              {cat.description && <p className="text-xs text-muted-foreground mb-3">{cat.description}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {catProducts.map((p) => (
                  <ProductCard key={p.id} product={p} variant="list" onClick={() => setSelectedProduct(p)} disabled={isClosed} />
                ))}
              </div>
            </section>
          );
        })}

        {/* Uncategorized */}
        {!showFeatured && uncategorized.length > 0 && (
          <section>
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-foreground mb-4 border-b border-border/50 pb-2">
              Outros
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {uncategorized.map((p) => (
                <ProductCard key={p.id} product={p} variant="list" onClick={() => setSelectedProduct(p)} disabled={isClosed} />
              ))}
            </div>
          </section>
        )}

        {filteredProducts.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            {searchQuery ? "Nenhum produto encontrado." : "Este cardápio ainda não possui produtos cadastrados."}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="text-center pb-28 pt-4">
        <p className="text-sm text-muted-foreground">
          Criado com ❤️ pela{" "}
          <a
            href="https://instagram.com/marketize"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:text-accent font-medium"
          >
            Marketize
          </a>
        </p>
      </footer>

      {/* Product Modal */}
      <ProductModal open={!!selectedProduct} onOpenChange={(o) => !o && setSelectedProduct(null)} product={selectedProduct} disabled={isClosed} />

      {/* Cart FAB */}
      <CartSidebar />
    </div>
  );
}

export default function PublicMenu() {
  return <MenuContent />;
}
