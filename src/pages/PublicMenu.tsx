import { useState, useRef, useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/contexts/CartContext";
import { CartSidebar } from "@/components/menu/CartSidebar";
import { CategoryNav } from "@/components/menu/CategoryNav";
import { ProductCard } from "@/components/menu/ProductCard";
import { ProductModal } from "@/components/menu/ProductModal";
import { MobileBottomNav } from "@/components/menu/MobileBottomNav";
import { RestaurantInfoSheet } from "@/components/menu/RestaurantInfoSheet";
import { SalesSheet } from "@/components/menu/SalesSheet";
import { WhatsAppFAB } from "@/components/menu/WhatsAppFAB";
import { PublicFooter } from "@/components/menu/PublicFooter";
import { Loader2, MapPin, Clock, Search, AlertTriangle, Tag, ChevronRight, Truck, Store, UtensilsCrossed } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { isRestaurantOpen } from "@/lib/restaurant-hours";
import { isSaleActiveToday } from "@/lib/sale-utils";
import { MenuThemeProvider, hexToRgb } from "@/contexts/MenuThemeContext";
import type { Tables } from "@/integrations/supabase/types";

type Product = Tables<"products">;
type Category = Tables<"categories">;
type Restaurant = Tables<"restaurants">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

/** Check if the delivery_mode supports both delivery and pickup */
function supportsDeliveryAndPickup(mode: string | null | undefined): boolean {
  const m = mode || "both";
  return ["both", "delivery_pickup", "all"].includes(m);
}

function supportsOnlyPickup(mode: string | null | undefined): boolean {
  const m = mode || "both";
  return m === "pickup";
}

function MenuContent() {
  const { orderType, setOrderType, restaurantId } = useCart();
  const [activeCategory, setActiveCategory] = useState<string | null>("__all__");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchVisible, setSearchVisible] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [salesOpen, setSalesOpen] = useState(false);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const searchRef = useRef<HTMLInputElement>(null);

  const isDineIn = orderType === "dine_in";

  const { data: restaurant, isLoading: loadingRestaurant } = useQuery({
    queryKey: ["public-restaurant", restaurantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurants")
        .select("*")
        .eq("id", restaurantId)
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
        .eq("restaurant_id", restaurantId)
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
        .eq("restaurant_id", restaurantId)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data as Product[];
    },
    enabled: !!restaurantId,
  });

  // Auto-set to pickup if restaurant only supports pickup
  useEffect(() => {
    if (!restaurant || isDineIn) return;
    if (supportsOnlyPickup(restaurant.delivery_mode)) {
      setOrderType("pickup");
    }
  }, [restaurant, isDineIn, setOrderType]);

  const handleCategoryClick = (id: string) => {
    setActiveCategory(id);
    if (id !== "__all__" && id !== "__featured__") {
      sectionRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleSearchClick = () => {
    setSearchVisible(true);
    setTimeout(() => searchRef.current?.focus(), 100);
  };

  const handleHomeClick = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setActiveCategory("__all__");
  };

  const handlePromosClick = () => {
    setSalesOpen(true);
  };

  // Auto-open promos on first visit of the day
  useEffect(() => {
    const saleProducts = products.filter((p) => isSaleActiveToday(p) && !(p as any).is_paused);
    if (saleProducts.length === 0) return;
    const today = new Date().toDateString();
    const key = `promos_shown_${restaurantId}`;
    if (sessionStorage.getItem(key) === today) return;
    const timer = setTimeout(() => {
      sessionStorage.setItem(key, today);
      setSalesOpen(true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [products, restaurantId]);

  // Filter out paused products and apply search
  const availableProducts = products.filter((p) => !(p as any).is_paused);
  const filteredProducts = availableProducts.filter((p) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || (p.description?.toLowerCase().includes(q));
  });

  const featured = filteredProducts.filter((p) => p.is_featured);
  const uncategorized = filteredProducts.filter((p) => !p.category_id);
  const promoCount = availableProducts.filter((p) => isSaleActiveToday(p)).length;

  const showAll = activeCategory === "__all__";
  const showFeatured = activeCategory === "__featured__";

  const openStatus = restaurant ? isRestaurantOpen(
    restaurant.working_hours as any,
    restaurant.manually_closed,
    (restaurant as any).manually_opened
  ) : { open: true, manualOverride: false };
  const isClosed = !openStatus.open;

  const canToggleDeliveryPickup = !isDineIn && restaurant && supportsDeliveryAndPickup(restaurant.delivery_mode);

  const primaryColor = restaurant?.theme_primary_color || "#ea580c";
  const secondaryColor = restaurant?.theme_secondary_color || "#fb923c";
  const themeValue = useMemo(() => ({ primaryColor, secondaryColor }), [primaryColor, secondaryColor]);

  if (loadingRestaurant) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white">
        <div className="w-16 h-16 rounded-full flex items-center justify-center mb-4" style={{ background: `linear-gradient(135deg, ${primaryColor}, ${secondaryColor})` }}>
          <Store className="h-8 w-8 text-white animate-pulse" />
        </div>
        <p className="text-gray-700 font-medium">Carregando cardápio...</p>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold text-gray-800">Restaurante não encontrado</h1>
          <p className="text-gray-500">Este cardápio não está disponível.</p>
        </div>
      </div>
    );
  }

  const deliveryTimeText = orderType === "delivery"
    ? restaurant.delivery_time_min && restaurant.delivery_time_max
      ? `${restaurant.delivery_time_min}-${restaurant.delivery_time_max} min`
      : null
    : orderType === "pickup"
      ? restaurant.pickup_time_min && restaurant.pickup_time_max
        ? `${restaurant.pickup_time_min}-${restaurant.pickup_time_max} min`
        : null
      : null;

  return (
    <MenuThemeProvider value={themeValue}>
    <div className="min-h-screen pb-32 md:pb-24" style={{ backgroundColor: "#fafafa" }}>
      {/* Banner */}
      <div className="relative max-w-4xl mx-auto">
        {restaurant.banner_url ? (
          <div className="h-40 md:h-56 overflow-hidden">
            <img src={restaurant.banner_url} alt="" className="w-full h-full object-cover" />
          </div>
        ) : (
          <div className="h-32" style={{ background: `linear-gradient(to right, rgba(${hexToRgb(primaryColor)}, 0.15), rgba(${hexToRgb(primaryColor)}, 0.05))` }} />
        )}

        {/* Status badge */}
        <div className="absolute top-3 right-3">
          {isDineIn ? (
            <span className="px-3 py-1.5 rounded-full text-xs font-bold text-white bg-blue-600/90 backdrop-blur-sm shadow-lg flex items-center gap-1">
              <UtensilsCrossed className="h-3 w-3" /> CARDÁPIO DIGITAL
            </span>
          ) : isClosed ? (
            <span className="px-3 py-1.5 rounded-full text-xs font-bold text-white bg-red-600/90 backdrop-blur-sm shadow-lg">
              FECHADO
            </span>
          ) : (
            <span className="px-3 py-1.5 rounded-full text-xs font-bold text-white bg-green-600/90 backdrop-blur-sm shadow-lg">
              ABERTO
            </span>
          )}
        </div>

      </div>

      {/* Restaurant header */}
      <div className="max-w-4xl mx-auto px-4 flex items-start gap-4 relative z-10">
        {restaurant.logo_url ? (
          <img
            src={restaurant.logo_url}
            alt={restaurant.name}
            className="w-20 h-20 md:w-24 md:h-24 -mt-10 md:-mt-12 flex-shrink-0 border-4 border-white rounded-xl shadow-lg object-cover bg-white"
          />
        ) : (
          <div className="w-20 h-20 md:w-24 md:h-24 -mt-10 md:-mt-12 flex-shrink-0 border-4 border-white rounded-xl shadow-lg flex items-center justify-center" style={{ backgroundColor: primaryColor }}>
            <span className="text-2xl md:text-3xl font-bold text-white">{restaurant.name.charAt(0)}</span>
          </div>
        )}
        <div className="pt-2 flex-1 min-w-0">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-800 truncate">{restaurant.name}</h1>
          <div className="flex items-center gap-2 mt-2 text-xs">
            <button onClick={() => setInfoSheetOpen(true)} className="flex items-center gap-0.5 text-gray-600 transition-colors font-medium" style={{ }} onMouseEnter={(e) => { e.currentTarget.style.color = primaryColor; }} onMouseLeave={(e) => { e.currentTarget.style.color = ""; }}>
              Ver mais <ChevronRight className="h-3 w-3" />
            </button>
            {promoCount > 0 && !isDineIn && (
              <>
                <div className="h-4 w-px bg-gray-300" />
                <button
                  onClick={() => setSalesOpen(true)}
                  className="flex items-center gap-1 px-3 py-1 rounded-full text-white text-xs font-semibold shadow-sm transition-opacity hover:opacity-90"
                  style={{ backgroundColor: primaryColor }}
                >
                  <Tag className="h-3 w-3" />
                  {promoCount} Promoções
                </button>
              </>
            )}
            <div className="h-4 w-px bg-gray-300" />
            {!isDineIn && orderType === "delivery" && restaurant.minimum_order_value && restaurant.minimum_order_value > 0 ? (
              <span className="text-gray-500">Pedido Mínimo {fmt(restaurant.minimum_order_value)}</span>
            ) : (
              restaurant.address && (
                <span className="flex items-center gap-1 text-gray-500"><MapPin className="h-3 w-3" /> {restaurant.address}</span>
              )
            )}
          </div>
        </div>
      </div>

      {/* Category Nav */}
      {categories.length > 0 && (
        <div className="max-w-4xl mx-auto mt-4">
          <CategoryNav categories={categories} activeId={activeCategory} onSelect={handleCategoryClick} />
        </div>
      )}

      {/* Search bar */}
      <div className="max-w-4xl mx-auto px-4 pt-4">
        <div className="relative mb-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            ref={searchRef}
            placeholder="Buscar no cardápio"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 h-12 bg-white border border-gray-200 rounded-lg text-base"
          />
        </div>
      </div>

      {/* Closed alert */}
      {isClosed && !isDineIn && (
        <div className="max-w-4xl mx-auto px-4 mt-2">
          <div className="p-4 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-center gap-4">
            <AlertTriangle className="h-8 w-8 shrink-0" />
            <p className="text-sm">
              Estamos fechados no momento.{openStatus.nextOpen ? ` ${openStatus.nextOpen}.` : ""} Você pode visualizar o cardápio!
            </p>
          </div>
        </div>
      )}

      {/* Delivery/Pickup toggle or static indicator */}
      {!isDineIn && !isClosed && (
        <div className="max-w-4xl mx-auto px-4">
          <div className="py-3 border-b border-gray-100 flex items-center justify-between">
            {canToggleDeliveryPickup ? (
              <div className="flex items-center bg-gray-100 rounded-full p-0.5">
                <button
                  onClick={() => setOrderType("delivery")}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    orderType === "delivery"
                      ? "bg-white shadow-sm"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                  style={orderType === "delivery" ? { color: primaryColor } : undefined}
                >
                  <Truck className="h-4 w-4" />
                  Entrega
                </button>
                <button
                  onClick={() => setOrderType("pickup")}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    orderType === "pickup"
                      ? "bg-white shadow-sm"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                  style={orderType === "pickup" ? { color: primaryColor } : undefined}
                >
                  <Store className="h-4 w-4" />
                  Retirada
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm text-gray-700">
                {orderType === "delivery" ? (
                  <><Truck className="h-4 w-4" /> <span className="font-medium">Entrega</span></>
                ) : (
                  <><Store className="h-4 w-4" /> <span className="font-medium">Retirada</span></>
                )}
              </div>
            )}
            {deliveryTimeText && (
              <div className="text-right">
                <span className="text-sm font-medium text-gray-900">Hoje</span>
                <span className="text-xs text-gray-600 ml-2">{deliveryTimeText}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Products */}
      <div className="px-4 py-6 space-y-8 max-w-4xl mx-auto">
        {/* Featured section - horizontal scroll */}
        {(showAll || showFeatured) && featured.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-gray-800 mt-2 mb-4">Em Destaque</h2>
            <div className="overflow-x-auto scrollbar-hide snap-x">
              <div className="flex gap-4">
                {featured.map((p) => (
                  <div key={p.id} className="flex-shrink-0 w-72 snap-start">
                    <ProductCard product={p} variant="card" onClick={() => setSelectedProduct(p)} disabled={isClosed && !isDineIn} />
                  </div>
                ))}
              </div>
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
              <h2 className="text-xl font-bold text-gray-900 mb-2 uppercase">
                {cat.name}
              </h2>
              {cat.description && <p className="text-gray-600 text-sm mb-3">{cat.description}</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {catProducts.map((p) => (
                  <ProductCard key={p.id} product={p} variant="list" onClick={() => setSelectedProduct(p)} disabled={isClosed && !isDineIn} />
                ))}
              </div>
            </section>
          );
        })}

        {/* Uncategorized */}
        {!showFeatured && uncategorized.length > 0 && (
          <section>
            <h2 className="text-xl font-bold text-gray-900 mb-2 uppercase">
              Outros
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {uncategorized.map((p) => (
                <ProductCard key={p.id} product={p} variant="list" onClick={() => setSelectedProduct(p)} disabled={isClosed && !isDineIn} />
              ))}
            </div>
          </section>
        )}

        {filteredProducts.length === 0 && (
          <div className="text-center py-16">
            <div className="w-24 h-24 rounded-full bg-gray-100 mx-auto flex items-center justify-center mb-4">
              <Search className="h-12 w-12 text-gray-400" />
            </div>
            <p className="text-gray-600 font-medium">
              {searchQuery ? "Nenhum produto encontrado." : "Este cardápio ainda não possui produtos cadastrados."}
            </p>
          </div>
        )}
      </div>


      {/* Restaurant Info Sheet */}
      <RestaurantInfoSheet open={infoSheetOpen} onOpenChange={setInfoSheetOpen} restaurant={restaurant} />

      {/* Sales Sheet */}
      {!isDineIn && (
        <SalesSheet
          open={salesOpen}
          onOpenChange={setSalesOpen}
          products={availableProducts.filter((p) => isSaleActiveToday(p))}
          onProductClick={setSelectedProduct}
          disabled={isClosed}
        />
      )}

      {/* Product Modal */}
      <ProductModal
        open={!!selectedProduct}
        onOpenChange={(o) => !o && setSelectedProduct(null)}
        product={selectedProduct}
        disabled={isClosed && !isDineIn}
        viewOnly={isDineIn}
      />

      {/* Cart + WhatsApp FABs - hide in dine_in mode */}
      {!isDineIn && <CartSidebar />}
      {!isDineIn && restaurant && <WhatsAppFAB phone={restaurant.phone} />}

      {/* Footer */}
      <PublicFooter />

      {/* Mobile Bottom Nav - hide in dine_in mode */}
      {!isDineIn && (
        <MobileBottomNav
          promoCount={promoCount}
          onSearchClick={handleSearchClick}
          onHomeClick={handleHomeClick}
          onPromosClick={handlePromosClick}
        />
      )}
    </div>
    </MenuThemeProvider>
  );
}

export default function PublicMenu() {
  return <MenuContent />;
}
