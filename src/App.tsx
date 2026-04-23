import { lazy, Suspense, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import LoadingScreen from "@/components/LoadingScreen";
import RouteContentFallback from "@/components/RouteContentFallback";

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

const preloadAdminPages = [
  () => import("./pages/admin/Dashboard"),
  () => import("./pages/admin/Orders"),
  () => import("./pages/admin/Products"),
  () => import("./pages/admin/Restaurant"),
  () => import("./pages/admin/Reports"),
];

const preloadSuperAdminPages = [
  () => import("./pages/superadmin/SuperDashboard"),
  () => import("./pages/superadmin/SuperAlerts"),
  () => import("./pages/superadmin/SuperRestaurants"),
  () => import("./pages/superadmin/SuperUsers"),
  () => import("./pages/superadmin/SuperHealth"),
];

function RoutePrefetcher() {
  useEffect(() => {
    const preload = () => {
      [...preloadAdminPages, ...preloadSuperAdminPages].forEach((loadPage) => {
        void loadPage().catch(() => undefined);
      });
    };

    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    if (ric) {
      const id = ric(preload);
      return () => window.cancelIdleCallback?.(id);
    }

    const timeoutId = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timeoutId);
  }, []);

  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <RoutePrefetcher />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/auth" element={<Auth />} />

              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/termos" element={<TermsOfUse />} />
              <Route path="/privacidade" element={<PrivacyPolicy />} />

              {/* Public menu routes - delivery */}
              <Route path="/menu/:slugOrId/delivery" element={<MenuLayout orderType="delivery" />}>
                <Route index element={<PublicMenu />} />
                <Route path="checkout" element={<Checkout />} />
              </Route>

              {/* Public menu routes - mesa */}
              <Route path="/menu/:slugOrId/mesa" element={<MenuLayout orderType="dine_in" />}>
                <Route index element={<PublicMenu />} />
                <Route path="checkout" element={<Checkout />} />
              </Route>

              {/* Order tracking (no online payment) */}
              <Route path="/menu/:slugOrId/pedido/:orderId" element={<OrderTracking />} />
              <Route path="/menu/:slugOrId/meus-pedidos" element={<MyOrders />} />
              <Route path="/menu/:slugOrId/pedido/:orderId/avaliar" element={<ReviewPage />} />

              {/* Public waiter mode */}
              <Route path="/waiter/:slugOrId" element={<WaiterPublic />} />

              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Suspense fallback={<RouteContentFallback compact />}><Dashboard /></Suspense>} />
                <Route path="restaurant" element={<Suspense fallback={<RouteContentFallback compact />}><Restaurant /></Suspense>} />
                <Route path="categories" element={<Suspense fallback={<RouteContentFallback compact />}><Categories /></Suspense>} />
                <Route path="products" element={<Suspense fallback={<RouteContentFallback compact />}><Products /></Suspense>} />
                <Route path="orders" element={<Suspense fallback={<RouteContentFallback compact />}><Orders /></Suspense>} />
                <Route path="coupons" element={<Suspense fallback={<RouteContentFallback compact />}><Coupons /></Suspense>} />
                <Route path="pos" element={<Suspense fallback={<RouteContentFallback compact />}><POS /></Suspense>} />
                <Route path="cash-register" element={<Suspense fallback={<RouteContentFallback compact />}><CashRegisterPage /></Suspense>} />
                <Route path="cmv" element={<Suspense fallback={<RouteContentFallback compact />}><CMVPage /></Suspense>} />
                <Route path="crm" element={<Suspense fallback={<RouteContentFallback compact />}><CRM /></Suspense>} />
                <Route path="kds" element={<Suspense fallback={<RouteContentFallback compact />}><KDS /></Suspense>} />
                <Route path="fiado" element={<Suspense fallback={<RouteContentFallback compact />}><CustomerTabs /></Suspense>} />
                <Route path="drivers" element={<Suspense fallback={<RouteContentFallback compact />}><Drivers /></Suspense>} />
                <Route path="waiter" element={<Suspense fallback={<RouteContentFallback compact />}><WaiterMode /></Suspense>} />
                <Route path="qrcodes" element={<Suspense fallback={<RouteContentFallback compact />}><TableQRCodes /></Suspense>} />
                <Route path="preview" element={<Suspense fallback={<RouteContentFallback compact />}><MenuPreview /></Suspense>} />
                <Route path="reports" element={<Suspense fallback={<RouteContentFallback compact />}><Reports /></Suspense>} />
                <Route path="reviews" element={<Suspense fallback={<RouteContentFallback compact />}><Reviews /></Suspense>} />
                <Route path="whatsapp-api" element={<Suspense fallback={<RouteContentFallback compact />}><WhatsAppApi /></Suspense>} />
                <Route path="profile" element={<Suspense fallback={<RouteContentFallback compact />}><Profile /></Suspense>} />
              </Route>
              <Route path="/superadmin" element={<SuperAdminLayout />}>
                <Route index element={<Suspense fallback={<RouteContentFallback compact />}><SuperDashboard /></Suspense>} />
                <Route path="alerts" element={<Suspense fallback={<RouteContentFallback compact />}><SuperAlerts /></Suspense>} />
                <Route path="restaurants" element={<Suspense fallback={<RouteContentFallback compact />}><SuperRestaurants /></Suspense>} />
                <Route path="users" element={<Suspense fallback={<RouteContentFallback compact />}><SuperUsers /></Suspense>} />
                <Route path="orders" element={<Suspense fallback={<RouteContentFallback compact />}><SuperOrders /></Suspense>} />
                <Route path="metrics" element={<Suspense fallback={<RouteContentFallback compact />}><SuperMetrics /></Suspense>} />
                <Route path="health" element={<Suspense fallback={<RouteContentFallback compact />}><SuperHealth /></Suspense>} />
                <Route path="adoption" element={<Suspense fallback={<RouteContentFallback compact />}><SuperAdoption /></Suspense>} />
                <Route path="whatsapp-strategy" element={<Suspense fallback={<RouteContentFallback compact />}><SuperWhatsAppAnalysis /></Suspense>} />
                <Route path="docs" element={<Suspense fallback={<RouteContentFallback compact />}><SuperDocs /></Suspense>} />
                <Route path="profile" element={<Suspense fallback={<RouteContentFallback compact />}><Profile /></Suspense>} />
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
