import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { Outlet } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

function deliveryModeSupports(mode: string | null | undefined, target: "delivery" | "dine_in"): boolean {
  const m = mode || "both";
  if (target === "delivery") {
    return ["delivery", "pickup", "both", "delivery_pickup", "all"].includes(m);
  }
  // dine_in
  return ["dine_in", "pickup_dine_in", "all"].includes(m);
}

function resolveInitialOrderType(mode: string | null | undefined, routeType: "delivery" | "dine_in"): "delivery" | "dine_in" {
  if (routeType === "dine_in") return "dine_in";
  const m = mode || "both";
  // If restaurant only supports pickup (no delivery), force pickup via the context later
  return "delivery";
}

export default function MenuLayout({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const [searchParams] = useSearchParams();
  const tableNumber = searchParams.get("table") || undefined;
  const navigate = useNavigate();

  const { data: restaurant, isLoading } = useResolvedRestaurant(slugOrId);

  // Redirect if route is incompatible with delivery_mode
  useEffect(() => {
    if (isLoading || !restaurant) return;
    const mode = restaurant.delivery_mode || "both";
    const slug = restaurant.slug;

    if (orderType === "delivery" && !deliveryModeSupports(mode, "delivery")) {
      // Restaurant is dine_in only, redirect to mesa
      navigate(`/menu/${slug}/mesa`, { replace: true });
    } else if (orderType === "dine_in" && !deliveryModeSupports(mode, "dine_in")) {
      // Restaurant doesn't support dine_in, redirect to delivery
      navigate(`/menu/${slug}/delivery`, { replace: true });
    }
  }, [restaurant, isLoading, orderType, navigate]);

  if (!slugOrId) return null;

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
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

  const resolvedType = resolveInitialOrderType(restaurant.delivery_mode, orderType);

  return (
    <CartProvider orderType={resolvedType} restaurantId={restaurant.id} slug={restaurant.slug} tableNumber={tableNumber}>
      <Outlet />
    </CartProvider>
  );
}
