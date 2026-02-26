import { useState, useRef, useEffect } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CartProvider } from "@/contexts/CartContext";
import { CartSidebar } from "@/components/menu/CartSidebar";
import { CategoryNav } from "@/components/menu/CategoryNav";
import { ProductCard } from "@/components/menu/ProductCard";
import { ProductModal } from "@/components/menu/ProductModal";
import { Loader2, MapPin, Clock } from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;
type Category = Tables<"categories">;
type Restaurant = Tables<"restaurants">;

function MenuContent({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { restaurantId } = useParams<{ restaurantId: string }>();
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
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

  useEffect(() => {
    if (categories.length > 0 && !activeCategory) {
      setActiveCategory(categories[0].id);
    }
  }, [categories]);

  const handleCategoryClick = (id: string) => {
    setActiveCategory(id);
    sectionRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Products without category
  const uncategorized = products.filter((p) => !p.category_id);
  // Featured products
  const featured = products.filter((p) => p.is_featured);

  if (loadingRestaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Restaurante não encontrado</h1>
          <p className="text-muted-foreground">Este cardápio não está disponível.</p>
        </div>
      </div>
    );
  }

  if (restaurant.manually_closed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">{restaurant.name}</h1>
          <p className="text-muted-foreground">Estamos fechados no momento. Volte mais tarde!</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      {/* Header */}
      <div className="relative">
        {restaurant.banner_url ? (
          <div className="h-40 sm:h-52 overflow-hidden">
            <img src={restaurant.banner_url} alt="" className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-background/90 to-transparent" />
          </div>
        ) : (
          <div className="h-28 bg-primary/10" />
        )}
        <div className="relative -mt-12 px-4 pb-4 flex items-end gap-4">
          {restaurant.logo_url ? (
            <img src={restaurant.logo_url} alt={restaurant.name} className="h-20 w-20 rounded-xl border-4 border-background object-cover shadow-md" />
          ) : (
            <div className="h-20 w-20 rounded-xl border-4 border-background bg-primary flex items-center justify-center shadow-md">
              <span className="text-2xl font-bold text-primary-foreground">{restaurant.name.charAt(0)}</span>
            </div>
          )}
          <div className="pb-1">
            <h1 className="text-xl font-bold">{restaurant.name}</h1>
            {restaurant.description && <p className="text-sm text-muted-foreground">{restaurant.description}</p>}
            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
              {restaurant.address && (
                <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {restaurant.address}</span>
              )}
              {orderType === "delivery" && restaurant.delivery_time_min && (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" /> {restaurant.delivery_time_min}-{restaurant.delivery_time_max} min
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Category Nav */}
      {categories.length > 0 && (
        <CategoryNav categories={categories} activeId={activeCategory} onSelect={handleCategoryClick} />
      )}

      {/* Products */}
      <div className="px-4 py-6 space-y-8 max-w-5xl mx-auto">
        {/* Featured section */}
        {featured.length > 0 && (
          <section>
            <h2 className="text-lg font-bold mb-3">⭐ Destaques</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {featured.map((p) => (
                <ProductCard key={p.id} product={p} onClick={() => setSelectedProduct(p)} />
              ))}
            </div>
          </section>
        )}

        {/* By category */}
        {categories.map((cat) => {
          const catProducts = products.filter((p) => p.category_id === cat.id);
          if (catProducts.length === 0) return null;
          return (
            <section key={cat.id} ref={(el: HTMLDivElement | null) => { sectionRefs.current[cat.id] = el; }}>
              <h2 className="text-lg font-bold mb-3">{cat.name}</h2>
              {cat.description && <p className="text-sm text-muted-foreground mb-3">{cat.description}</p>}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {catProducts.map((p) => (
                  <ProductCard key={p.id} product={p} onClick={() => setSelectedProduct(p)} />
                ))}
              </div>
            </section>
          );
        })}

        {/* Uncategorized */}
        {uncategorized.length > 0 && (
          <section>
            <h2 className="text-lg font-bold mb-3">Outros</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {uncategorized.map((p) => (
                <ProductCard key={p.id} product={p} onClick={() => setSelectedProduct(p)} />
              ))}
            </div>
          </section>
        )}

        {products.length === 0 && (
          <div className="text-center py-16 text-muted-foreground">
            Este cardápio ainda não possui produtos cadastrados.
          </div>
        )}
      </div>

      {/* Product Modal */}
      <ProductModal open={!!selectedProduct} onOpenChange={(o) => !o && setSelectedProduct(null)} product={selectedProduct} />

      {/* Cart FAB */}
      <CartSidebar />
    </div>
  );
}

export default function PublicMenu({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { restaurantId } = useParams<{ restaurantId: string }>();
  if (!restaurantId) return null;

  return (
    <CartProvider orderType={orderType} restaurantId={restaurantId}>
      <MenuContent orderType={orderType} />
    </CartProvider>
  );
}
