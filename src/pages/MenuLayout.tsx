import { useParams, useSearchParams, useNavigate, Outlet } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";
import { usePublicMenuData } from "@/hooks/usePublicMenuData";
import { MenuSkeleton } from "@/components/menu/MenuSkeleton";
import { Suspense, useEffect } from "react";
import RouteContentFallback from "@/components/RouteContentFallback";
import { canPrefetchOnCurrentConnection } from "@/lib/network-prefetch";
import { CartRecoveryHandler } from "@/components/menu/CartRecoveryHandler";

function deliveryModeSupports(mode: string | null | undefined, target: "delivery" | "dine_in"): boolean {
  const m = mode || "both";
  if (target === "delivery") {
    return ["delivery", "pickup", "both", "delivery_pickup", "all"].includes(m);
  }
  return ["dine_in", "pickup_dine_in", "all"].includes(m);
}

export default function MenuLayout({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const [searchParams] = useSearchParams();
  const tableNumber = searchParams.get("table") || undefined;
  const navigate = useNavigate();

  const { data, isPending, error, refetch, isFetching } = usePublicMenuData(slugOrId);
  const restaurant = data?.restaurant;

  useEffect(() => {
    if (!slugOrId) return;
    performance.mark(`menu-route-start:${slugOrId}`);
    return () => performance.clearMarks(`menu-route-start:${slugOrId}`);
  }, [slugOrId]);

  useEffect(() => {
    if (!slugOrId || !restaurant) return;
    const startMark = `menu-route-start:${slugOrId}`;
    const endMark = `menu-route-ready:${slugOrId}`;
    const measureName = `menu-route-duration:${slugOrId}`;
    performance.mark(endMark);
    try {
      performance.measure(measureName, startMark, endMark);
      const [entry] = performance.getEntriesByName(measureName).slice(-1);
      if (entry) {
        console.info("[menu-performance] route ready", {
          slugOrId,
          duration_ms: Math.round(entry.duration),
          products: data?.products.length ?? 0,
          categories: data?.categories.length ?? 0,
          banners: data?.banners.length ?? 0,
        });
      }
    } catch {
      // noop
    }
    return () => {
      performance.clearMarks(endMark);
      performance.clearMeasures(measureName);
    };
  }, [slugOrId, restaurant, data]);

  useEffect(() => {
    if (!error) return;
    console.warn("[menu-performance] route load failed", {
      slugOrId,
      message: error.message,
    });
  }, [error, slugOrId]);

  // Redirect if route is incompatible with delivery_mode
  useEffect(() => {
    if (isPending || !restaurant) return;
    const mode = restaurant.delivery_mode || "both";
    const slug = restaurant.slug;

    if (orderType === "delivery" && !deliveryModeSupports(mode, "delivery")) {
      navigate(`/menu/${slug}/mesa`, { replace: true });
    } else if (orderType === "dine_in" && !deliveryModeSupports(mode, "dine_in")) {
      navigate(`/menu/${slug}/delivery`, { replace: true });
    }
  }, [restaurant, isPending, orderType, navigate]);

  // Inject preload for the banner image as soon as we know the URL — pulls
  // it ahead of the React tree mount and improves LCP significantly on mobile.
  useEffect(() => {
    const url = restaurant?.banner_url;
    if (!url) return;
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "image";
    link.href = url;
    (link as any).fetchPriority = "high";
    document.head.appendChild(link);
    return () => {
      document.head.removeChild(link);
    };
  }, [restaurant?.banner_url]);

  // Prefetch heavy chunks during browser idle so navigation/cart open feels instant.
  useEffect(() => {
    if (!restaurant || !canPrefetchOnCurrentConnection()) return;

    const prefetch = () => {
      import("@/pages/Checkout").catch(() => {});
      import("@/components/menu/ProductModal").catch(() => {});
      import("@/components/menu/CartSidebar").catch(() => {});
    };
    const ric = (window as any).requestIdleCallback as undefined | ((cb: () => void) => number);
    if (ric) {
      const id = ric(prefetch);
      return () => (window as any).cancelIdleCallback?.(id);
    }
    const t = setTimeout(prefetch, 1500);
    return () => clearTimeout(t);
  }, [restaurant]);

  if (!slugOrId) return null;

  // Only show full skeleton when we have nothing to display (cold load).
  // With placeholderData: keepPreviousData, revisits render instantly.
  if (isPending && !data) {
    return <MenuSkeleton />;
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Não foi possível abrir o cardápio</h1>
          <p className="text-muted-foreground">
            {error ? "Verifique a conexão e tente novamente." : "Este cardápio não está disponível."}
          </p>
          {error && (
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex h-10 items-center justify-center rounded-md border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              disabled={isFetching}
            >
              {isFetching ? "Atualizando..." : "Tentar novamente"}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <CartProvider orderType={orderType} restaurantId={restaurant.id} slug={restaurant.slug} tableNumber={tableNumber}>
      <CartRecoveryHandler restaurantId={restaurant.id} slug={restaurant.slug} />
      <main>
        <Suspense fallback={data ? null : <RouteContentFallback compact />}>
          <Outlet context={{ menuData: data }} />
        </Suspense>
      </main>
    </CartProvider>
  );
}
