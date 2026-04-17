import { useParams, useSearchParams, useNavigate, Outlet } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";
import { usePublicMenuData } from "@/hooks/usePublicMenuData";
import { MenuSkeleton } from "@/components/menu/MenuSkeleton";
import { useEffect } from "react";

function deliveryModeSupports(mode: string | null | undefined, target: "delivery" | "dine_in"): boolean {
  const m = mode || "both";
  if (target === "delivery") {
    return ["delivery", "pickup", "both", "delivery_pickup", "all"].includes(m);
  }
  return ["dine_in", "pickup_dine_in", "all"].includes(m);
}

function resolveInitialOrderType(routeType: "delivery" | "dine_in"): "delivery" | "dine_in" {
  return routeType;
}

export default function MenuLayout({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const [searchParams] = useSearchParams();
  const tableNumber = searchParams.get("table") || undefined;
  const navigate = useNavigate();

  const { data, isLoading } = usePublicMenuData(slugOrId);
  const restaurant = data?.restaurant;

  // Redirect if route is incompatible with delivery_mode
  useEffect(() => {
    if (isLoading || !restaurant) return;
    const mode = restaurant.delivery_mode || "both";
    const slug = restaurant.slug;

    if (orderType === "delivery" && !deliveryModeSupports(mode, "delivery")) {
      navigate(`/menu/${slug}/mesa`, { replace: true });
    } else if (orderType === "dine_in" && !deliveryModeSupports(mode, "dine_in")) {
      navigate(`/menu/${slug}/delivery`, { replace: true });
    }
  }, [restaurant, isLoading, orderType, navigate]);

  if (!slugOrId) return null;

  if (isLoading) {
    return <MenuSkeleton />;
  }

  if (!restaurant) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-bold">Restaurante não encontrado</h1>
          <p className="text-muted-foreground">Este cardápio não está disponível.</p>
        </div>
      </div>
    );
  }

  const resolvedType = resolveInitialOrderType(orderType);

  return (
    <CartProvider orderType={resolvedType} restaurantId={restaurant.id} slug={restaurant.slug} tableNumber={tableNumber}>
      <Outlet context={{ menuData: data }} />
    </CartProvider>
  );
}
