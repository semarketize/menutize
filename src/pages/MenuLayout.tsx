import { useParams, useSearchParams } from "react-router-dom";
import { Outlet } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { Loader2 } from "lucide-react";

export default function MenuLayout({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { slugOrId } = useParams<{ slugOrId: string }>();
  const [searchParams] = useSearchParams();
  const tableNumber = searchParams.get("table") || undefined;

  const { data: restaurant, isLoading } = useResolvedRestaurant(slugOrId);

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

  return (
    <CartProvider orderType={orderType} restaurantId={restaurant.id} slug={restaurant.slug} tableNumber={tableNumber}>
      <Outlet />
    </CartProvider>
  );
}
