import { useParams, useSearchParams } from "react-router-dom";
import { Outlet } from "react-router-dom";
import { CartProvider } from "@/contexts/CartContext";

export default function MenuLayout({ orderType }: { orderType: "delivery" | "dine_in" }) {
  const { restaurantId } = useParams<{ restaurantId: string }>();
  const [searchParams] = useSearchParams();
  const tableNumber = searchParams.get("table") || undefined;
  if (!restaurantId) return null;

  return (
    <CartProvider orderType={orderType} restaurantId={restaurantId} tableNumber={tableNumber}>
      <Outlet />
    </CartProvider>
  );
}
