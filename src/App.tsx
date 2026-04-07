import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import AdminLayout from "./components/AdminLayout";
import SuperAdminLayout from "./components/SuperAdminLayout";
import Dashboard from "./pages/admin/Dashboard";
import Restaurant from "./pages/admin/Restaurant";
import Categories from "./pages/admin/Categories";
import Products from "./pages/admin/Products";
import Orders from "./pages/admin/Orders";
import Coupons from "./pages/admin/Coupons";
import WaiterMode from "./pages/admin/WaiterMode";
import TableQRCodes from "./pages/admin/TableQRCodes";
import MenuPreview from "./pages/admin/MenuPreview";
import Profile from "./pages/admin/Profile";
import Reports from "./pages/admin/Reports";
import SuperDashboard from "./pages/superadmin/SuperDashboard";
import SuperRestaurants from "./pages/superadmin/SuperRestaurants";
import SuperUsers from "./pages/superadmin/SuperUsers";
import SuperOrders from "./pages/superadmin/SuperOrders";
import MenuLayout from "./pages/MenuLayout";
import PublicMenu from "./pages/PublicMenu";
import Checkout from "./pages/Checkout";
import OrderTracking from "./pages/OrderTracking";
import WaiterPublic from "./pages/WaiterPublic";
import ReviewPage from "./pages/ReviewPage";
import Reviews from "./pages/admin/Reviews";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 1000 * 60,
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<Auth />} />

            <Route path="/reset-password" element={<ResetPassword />} />

            {/* Public menu routes - delivery */}
            <Route path="/menu/:restaurantId/delivery" element={<MenuLayout orderType="delivery" />}>
              <Route index element={<PublicMenu />} />
              <Route path="checkout" element={<Checkout />} />
            </Route>

            {/* Public menu routes - mesa */}
            <Route path="/menu/:restaurantId/mesa" element={<MenuLayout orderType="dine_in" />}>
              <Route index element={<PublicMenu />} />
              <Route path="checkout" element={<Checkout />} />
            </Route>

            {/* Order tracking (no cart needed) */}
            <Route path="/menu/:restaurantId/pedido/:orderId" element={<OrderTracking />} />
            <Route path="/menu/:restaurantId/pedido/:orderId/avaliar" element={<ReviewPage />} />

            {/* Public waiter mode */}
            <Route path="/waiter/:restaurantId" element={<WaiterPublic />} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="restaurant" element={<Restaurant />} />
              <Route path="categories" element={<Categories />} />
              <Route path="products" element={<Products />} />
              <Route path="orders" element={<Orders />} />
              <Route path="coupons" element={<Coupons />} />
              <Route path="waiter" element={<WaiterMode />} />
              <Route path="qrcodes" element={<TableQRCodes />} />
              <Route path="preview" element={<MenuPreview />} />
              <Route path="reports" element={<Reports />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="/superadmin" element={<SuperAdminLayout />}>
              <Route index element={<SuperDashboard />} />
              <Route path="restaurants" element={<SuperRestaurants />} />
              <Route path="users" element={<SuperUsers />} />
              <Route path="orders" element={<SuperOrders />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
