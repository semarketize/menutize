import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import RouteContentFallback from "@/components/RouteContentFallback";
import AuthCallbackGuard from "@/components/AuthCallbackGuard";
import CustomDomainRouter from "@/components/CustomDomainRouter";
import { canPrefetchOnCurrentConnection } from "@/lib/network-prefetch";

// Eager-loaded (critical path)
import AdminLayout from "./components/AdminLayout";
import SuperAdminLayout from "./components/SuperAdminLayout";
// Index is eager to render LCP (H1) immediately without Suspense delay
import Index from "./pages/Index";
import MenuLayout from "./pages/MenuLayout";
import PublicMenu from "./pages/PublicMenu";

// Lazy-loaded pages
const Auth = lazy(() => import("./pages/Auth"));
const Dashboard = lazy(() => import("./pages/admin/Dashboard"));
const Restaurant = lazy(() => import("./pages/admin/Restaurant"));
const Categories = lazy(() => import("./pages/admin/Categories"));
const Products = lazy(() => import("./pages/admin/Products"));
const Coupons = lazy(() => import("./pages/admin/Coupons"));
const CMVPage = lazy(() => import("./pages/admin/CMV"));
const CRM = lazy(() => import("./pages/admin/CRM"));
const Financeiro = lazy(() => import("./pages/admin/Financeiro"));
const Pedidos = lazy(() => import("./pages/admin/Pedidos"));
const Caixa = lazy(() => import("./pages/admin/Caixa"));

const MenuPreview = lazy(() => import("./pages/admin/MenuPreview"));
const Profile = lazy(() => import("./pages/admin/Profile"));
const Reports = lazy(() => import("./pages/admin/Reports"));
const Reviews = lazy(() => import("./pages/admin/Reviews"));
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
const SuperWhatsAppAntibanQueue = lazy(() => import("./pages/superadmin/SuperWhatsAppAntibanQueue"));
const SuperPaymentsE2ETest = lazy(() => import("./pages/superadmin/SuperPaymentsE2ETest"));
const SuperPaymentActivations = lazy(() => import("./pages/superadmin/SuperPaymentActivations"));
const SuperSupport = lazy(() => import("./pages/superadmin/SuperSupport"));
const Checkout = lazy(() => import("./pages/Checkout"));
const PixPayment = lazy(() => import("./pages/PixPayment"));
const CardPayment = lazy(() => import("./pages/CardPayment"));
const OrderTracking = lazy(() => import("./pages/OrderTracking"));
const MyOrders = lazy(() => import("./pages/MyOrders"));
const WaiterPublic = lazy(() => import("./pages/WaiterPublic"));
const ReviewPage = lazy(() => import("./pages/ReviewPage"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const TermsOfUse = lazy(() => import("./pages/TermsOfUse"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const RefundPolicy = lazy(() => import("./pages/RefundPolicy"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Kitchen = lazy(() => import("./pages/Kitchen"));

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

function withRouteSuspense(element: ReactNode, fallback: ReactNode = <RouteContentFallback compact />) {
  return <Suspense fallback={fallback}>{element}</Suspense>;
}

const idlePrefetchRoutes = [
  () => import("./pages/admin/Dashboard"),
  () => import("./pages/admin/Orders"),
  () => import("./pages/admin/Products"),
  () => import("./pages/admin/Restaurant"),
  () => import("./pages/admin/Reports"),
  () => import("./pages/superadmin/SuperDashboard"),
];

function RoutePrefetcher() {
  useEffect(() => {
    if (!canPrefetchOnCurrentConnection()) return;

    let cancelled = false;
    let timeoutId: number | null = null;

    const queue = [...idlePrefetchRoutes];
    const runNext = () => {
      if (cancelled || queue.length === 0) return;

      const loadPage = queue.shift();
      if (loadPage) {
        void loadPage().catch(() => undefined);
      }

      if (queue.length > 0) {
        schedule();
      }
    };

    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const schedule = () => {
      if (ric) {
        const id = ric(() => runNext());
        return () => window.cancelIdleCallback?.(id);
      }

      timeoutId = window.setTimeout(runNext, 250);
      return () => {
        if (timeoutId) {
          window.clearTimeout(timeoutId);
        }
      };
    };

    const cleanup = schedule();

    const handleVisibilityChange = () => {
      if (!document.hidden && queue.length > 0) {
        runNext();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      cleanup?.();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
    };
  }, []);

  return null;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthCallbackGuard>
          <AuthProvider>
            <RoutePrefetcher />
            <CustomDomainRouter>
            <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={withRouteSuspense(<Auth />)} />

            <Route path="/reset-password" element={withRouteSuspense(<ResetPassword />)} />
            <Route path="/termos" element={withRouteSuspense(<TermsOfUse />)} />
            <Route path="/privacidade" element={withRouteSuspense(<PrivacyPolicy />)} />
            <Route path="/reembolso" element={withRouteSuspense(<RefundPolicy />)} />
            <Route path="/trocas-e-reembolsos" element={<Navigate to="/reembolso" replace />} />

            {/* Public menu routes - delivery */}
            <Route path="/menu/:slugOrId/delivery" element={withRouteSuspense(<MenuLayout orderType="delivery" />)}>
              <Route index element={<PublicMenu />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="pagamento/:orderId" element={withRouteSuspense(<PixPayment />)} />
              <Route path="pagamento-cartao/:orderId" element={withRouteSuspense(<CardPayment />)} />
            </Route>

            {/* Public menu routes - mesa */}
            <Route path="/menu/:slugOrId/mesa" element={withRouteSuspense(<MenuLayout orderType="dine_in" />)}>
              <Route index element={<PublicMenu />} />
              <Route path="checkout" element={<Checkout />} />
              <Route path="pagamento/:orderId" element={withRouteSuspense(<PixPayment />)} />
              <Route path="pagamento-cartao/:orderId" element={withRouteSuspense(<CardPayment />)} />
            </Route>

            {/* Order tracking (no online payment) */}
            <Route path="/menu/:slugOrId/pedido/:orderId" element={withRouteSuspense(<OrderTracking />)} />
            <Route path="/menu/:slugOrId/meus-pedidos" element={withRouteSuspense(<MyOrders />)} />
            <Route path="/menu/:slugOrId/pedido/:orderId/avaliar" element={withRouteSuspense(<ReviewPage />)} />

            {/* Public waiter mode */}
            <Route path="/waiter/:slugOrId" element={withRouteSuspense(<WaiterPublic />)} />

            {/* Public kitchen TV view (Modo Cozinha) — requires ?code=XXXX */}
            <Route path="/kitchen/:slug" element={withRouteSuspense(<Kitchen />)} />

            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="restaurant" element={<Restaurant />} />
              <Route path="categories" element={<Categories />} />
              <Route path="products" element={<Products />} />
              <Route path="coupons" element={<Coupons />} />
              <Route path="cmv" element={<CMVPage />} />
              <Route path="crm" element={<CRM />} />
              <Route path="financeiro" element={<Financeiro />} />
              <Route path="preview" element={<MenuPreview />} />
              <Route path="reports" element={<Reports />} />
              <Route path="reviews" element={<Reviews />} />
              <Route path="profile" element={<Profile />} />

              {/* Hubs novos (Pedidos & Entregas, Caixa & Vendas) */}
              <Route path="pedidos" element={<Pedidos />} />
              <Route path="caixa" element={<Caixa />} />

              {/* Redirects retro-compatíveis para os hubs */}
              <Route path="orders" element={<Navigate to="/admin/pedidos?tab=lista" replace />} />
              <Route path="kds" element={<Navigate to="/admin/pedidos?tab=kds" replace />} />
              <Route path="drivers" element={<Navigate to="/admin/pedidos?tab=entregadores" replace />} />
              <Route path="waiter" element={<Navigate to="/admin/pedidos?tab=garcom" replace />} />
              <Route path="pos" element={<Navigate to="/admin/caixa?tab=pdv" replace />} />
              <Route path="cash-register" element={<Navigate to="/admin/caixa?tab=caixa" replace />} />
              <Route path="fiado" element={<Navigate to="/admin/caixa?tab=fiado" replace />} />
              {/* QR Codes e WhatsApp setup migraram para Configurações */}
              <Route path="qrcodes" element={<Navigate to="/admin/restaurant?tab=tables" replace />} />
              <Route path="whatsapp-api" element={<Navigate to="/admin/restaurant?tab=whatsapp" replace />} />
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
              <Route path="whatsapp-antiban" element={<SuperWhatsAppAntibanQueue />} />
              <Route path="docs" element={<SuperDocs />} />
              <Route path="payments-e2e-test" element={<SuperPaymentsE2ETest />} />
              <Route path="payment-activations" element={<SuperPaymentActivations />} />
              <Route path="atendimento" element={<SuperSupport />} />
              <Route path="profile" element={<Profile />} />
            </Route>
            <Route path="*" element={withRouteSuspense(<NotFound />)} />
          </Routes>
            </CustomDomainRouter>
          </AuthProvider>
        </AuthCallbackGuard>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
