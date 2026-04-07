import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { OrderNotificationProvider, useOrderNotifications } from "@/contexts/OrderNotificationContext";
import { ThermalPrinterProvider } from "@/contexts/ThermalPrinterContext";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRestaurant } from "@/hooks/useRestaurant";
import { isRestaurantOpen } from "@/lib/restaurant-hours";
import { Bell, ExternalLink, LayoutDashboard, ClipboardList, ShoppingBag, Settings } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";

const routeTitles: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/restaurant": "Configurações",
  "/admin/categories": "Categorias",
  "/admin/products": "Produtos",
  "/admin/orders": "Pedidos",
  "/admin/coupons": "Cupons",
  "/admin/waiter": "Modo Garçom",
  "/admin/qrcodes": "QR Codes",
  "/admin/reports": "Relatórios",
  "/admin/reviews": "Avaliações",
  "/admin/preview": "Preview",
  "/admin/profile": "Meu Perfil",
};

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

const mobileNavItems = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Pedidos", url: "/admin/orders", icon: ClipboardList },
  { title: "Produtos", url: "/admin/products", icon: ShoppingBag },
  { title: "Config", url: "/admin/restaurant", icon: Settings },
];

function AdminHeaderContent() {
  const { user } = useAuth();
  const { restaurant } = useRestaurant();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { pendingCount } = useOrderNotifications();

  const currentTitle = routeTitles[location.pathname] || "Painel Administrativo";
  const userInitial = user?.email?.[0]?.toUpperCase() || "U";
  const firstName = user?.user_metadata?.full_name?.split(" ")[0] || user?.email?.split("@")[0] || "";

  const slug = (restaurant as any)?.slug || restaurant?.id;
  const menuUrl = slug ? `${window.location.origin}/menu/${slug}/delivery` : null;

  return (
    <>
      <header className="admin-header-gradient h-14 flex items-center px-4 md:px-6 gap-3 sticky top-0 z-10">
        <SidebarTrigger />

        {/* Greeting + page title */}
        <div className="flex flex-col min-w-0">
          <span className="text-foreground font-semibold text-sm leading-tight truncate">{currentTitle}</span>
          {!isMobile && firstName && (
            <span className="text-[11px] text-muted-foreground leading-tight">{getGreeting()}, {firstName}</span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {/* Open menu button */}
          {menuUrl && !isMobile && (
            <Button variant="ghost" size="sm" className="h-8 text-xs gap-1.5 text-muted-foreground hover:text-foreground" asChild>
              <a href={menuUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                Abrir Cardápio
              </a>
            </Button>
          )}

          {/* Notification bell */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 relative"
            onClick={() => navigate("/admin/orders")}
          >
            <Bell className="h-4 w-4" />
            {pendingCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-destructive-foreground animate-pulse">
                {pendingCount > 99 ? "99+" : pendingCount}
              </span>
            )}
          </Button>

          {/* Avatar */}
          <Avatar className="h-7 w-7">
            <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-semibold">{userInitial}</AvatarFallback>
          </Avatar>
        </div>
      </header>

      <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-auto pb-20 md:pb-8">
        <Outlet />
      </main>

      {/* Mobile bottom nav */}
      {isMobile && (
        <nav className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border/60 flex items-center justify-around h-14 safe-area-bottom">
          {mobileNavItems.map((item) => {
            const isActive = location.pathname === item.url;
            return (
              <button
                key={item.url}
                onClick={() => navigate(item.url)}
                className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors relative ${
                  isActive ? "text-primary" : "text-muted-foreground"
                }`}
              >
                <div className="relative">
                  <item.icon className="h-5 w-5" />
                  {item.url === "/admin/orders" && pendingCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-destructive px-1 text-[8px] font-bold text-destructive-foreground">
                      {pendingCount > 9 ? "9+" : pendingCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium">{item.title}</span>
                {isActive && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-primary" />
                )}
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}

export default function AdminLayout() {
  const { user, isAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary text-lg">Carregando...</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;

  return (
    <ThermalPrinterProvider>
      <OrderNotificationProvider>
        <SidebarProvider>
          <div className="min-h-screen flex w-full">
            <AdminSidebar />
            <div className="flex-1 flex flex-col min-w-0">
              <AdminHeaderContent />
            </div>
          </div>
        </SidebarProvider>
      </OrderNotificationProvider>
    </ThermalPrinterProvider>
  );
}
