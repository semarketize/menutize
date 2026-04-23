import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import LoadingScreen from "@/components/LoadingScreen";

// Eager-loaded (critical path)
import AdminLayout from "./components/AdminLayout";
// Index is eager to render LCP (H1) immediately without Suspense delay
import Index from "./pages/Index";

// Lazy-loaded pages
const Auth = lazy(() => import("./pages/Auth"));
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const Restaurant = lazy(() => import("./pages/admin/Restaurant"));
const Categories = lazy(() => import("./pages/admin/Categories"));
const Products = lazy(() => import("./pages/admin/Products"));
const Orders = lazy(() => import("./pages/admin/Orders"));
const Coupons = lazy(() => import("./pages/admin/Coupons"));
const WaiterMode = lazy(() => import("./pages/admin/WaiterMode"));
const POS = lazy(() => import("./pages/admin/POS"));
const CashRegisterPage = lazy(() => import("./pages/admin/CashRegister"));
const CMVPage = lazy(() => import("./pages/admin/CMV"));
const CRM = lazy(() => import("./pages/admin/CRM"));
const KDS = lazy(() => import("./pages/admin/KDS"));
const CustomerTabs = lazy(() => import("./pages/admin/CustomerTabs"));
const Drivers = lazy(() => import("./pages/admin/Drivers"));

const TableQRCodes = lazy(() => import("./pages/admin/TableQRCodes"));
const MenuPreview = lazy(() => import("./pages/admin/MenuPreview"));
const Profile = lazy(() => import("./pages/admin/Profile"));
const Reports = lazy(() => import("./pages/admin/Reports"));
const Reviews = lazy(() => import("./pages/admin/Reviews"));
const WhatsAppApi = lazy(() => import("./pages/admin/WhatsAppApi"));
const SuperAdminLayout = lazy(() => import("./components/SuperAdminLayout"));
const SuperDashboard = lazy(() => import("./pages/superadmin/SuperDashboard"));
const SuperRestaurants = lazy(() => import("./pages/superadmin/SuperRestaurants"));
const SuperUsers = lazy(() => import("./pages/superadmin/SuperUsers"));
const SuperOrders = lazy(() => import("./pages/superadmin/SuperOrders"));
const SuperAlerts = lazy(() => import("./pages/superadmin/SuperAlerts"));
const SuperMetrics = lazy(() => import("./pages/superadmin/SuperMetrics"));
const SuperHealth = lazy(() => import("./pages/superadmin/SuperHealth"));
const SuperAdoption = lazy(() => import("./pages/superadmin/SuperAdoption"));
const SuperDocs = lazy(() => import("./pages/superadmin/SuperDocs"));
const SuperWhatsAppAnalysis = lazy(() => import("./pages/superadmin/SuperWhatsAppAnalysis"));
const MenuLayout = lazy(() => import("./pages/MenuLayout"));
const PublicMenu = lazy(() => import("./pages/PublicMenu"));
const Checkout = lazy(() => import("./pages/Checkout"));
const OrderTracking = lazy(() => import("./pages/OrderTracking"));
const MyOrders = lazy(() => import("./pages/MyOrders"));
const WaiterPublic = lazy(() => import("./pages/WaiterPublic"));
const ReviewPage = lazy(() => import("./pages/ReviewPage"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const TermsOfUse = lazy(() => import("./pages/TermsOfUse"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const NotFound = lazy(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 5 * 60 * 1000, // 5 min
      gcTime: 30 * 60 * 1000, // 30 min — keep cache for back-navigation
      refetchOnWindowFocus: false,
    },
  },
});

function PageLoader() {
  return <LoadingScreen />;
}

// Lighter fallback for nested menu routes (Checkout etc.) to avoid a full-screen
// LoadingScreen flash when navigating between already-loaded layouts.
function MenuRouteFallback() {
  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/auth" element={<Auth />} />

              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/termos" element={<TermsOfUse />} />
              <Route path="/privacidade" element={<PrivacyPolicy />} />

              {/* Public menu routes - delivery */}
              <Route path="/menu/:slugOrId/delivery" element={<MenuLayout orderType="delivery" />}>
                <Route index element={<Suspense fallback={<MenuRouteFallback />}><PublicMenu /></Suspense>} />
                <Route path="checkout" element={<Suspense fallback={<MenuRouteFallback />}><Checkout /></Suspense>} />
              </Route>

              {/* Public menu routes - mesa */}
              <Route path="/menu/:slugOrId/mesa" element={<MenuLayout orderType="dine_in" />}>
                <Route index element={<Suspense fallback={<MenuRouteFallback />}><PublicMenu /></Suspense>} />
                <Route path="checkout" element={<Suspense fallback={<MenuRouteFallback />}><Checkout /></Suspense>} />
              </Route>

              {/* Order tracking (no online payment) */}
              <Route path="/menu/:slugOrId/pedido/:orderId" element={<OrderTracking />} />
              <Route path="/menu/:slugOrId/meus-pedidos" element={<MyOrders />} />
              <Route path="/menu/:slugOrId/pedido/:orderId/avaliar" element={<ReviewPage />} />

              {/* Public waiter mode */}
              <Route path="/waiter/:slugOrId" element={<WaiterPublic />} />

              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="restaurant" element={<Restaurant />} />
                <Route path="categories" element={<Categories />} />
                <Route path="products" element={<Products />} />
                <Route path="orders" element={<Orders />} />
                <Route path="coupons" element={<Coupons />} />
                <Route path="pos" element={<POS />} />
                <Route path="cash-register" element={<CashRegisterPage />} />
                
                <Route path="cmv" element={<CMVPage />} />
                <Route path="crm" element={<CRM />} />
                <Route path="kds" element={<KDS />} />
                <Route path="fiado" element={<CustomerTabs />} />
                <Route path="drivers" element={<Drivers />} />
                <Route path="waiter" element={<WaiterMode />} />
                <Route path="qrcodes" element={<TableQRCodes />} />
                <Route path="preview" element={<MenuPreview />} />
                <Route path="reports" element={<Reports />} />
                <Route path="reviews" element={<Reviews />} />
                <Route path="whatsapp-api" element={<WhatsAppApi />} />
                <Route path="profile" element={<Profile />} />
              </Route>
              <Route path="/superadmin" element={<SuperAdminLayout />}>
                <Route index element={<SuperDashboard />} />
                <Route path="alerts" element={<SuperAlerts />} />
                <Route path="restaurants" element={<SuperRestaurants />} />
                <Route path="users" element={<SuperUsers />} />
                <Route path="orders" element={<SuperOrders />} />
                <Route path="metrics" element={<SuperMetrics />} />
                <Route path="health" element={<SuperHealth />} />
                <Route path="adoption" element={<SuperAdoption />} />
                <Route path="whatsapp-strategy" element={<SuperWhatsAppAnalysis />} />
                <Route path="docs" element={<SuperDocs />} />
                <Route path="profile" element={<Profile />} />
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
