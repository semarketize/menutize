import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { OrderNotificationProvider } from "@/contexts/OrderNotificationContext";
import { ThermalPrinterProvider } from "@/contexts/ThermalPrinterContext";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useRestaurant } from "@/hooks/useRestaurant";
import { isRestaurantOpen } from "@/lib/restaurant-hours";
import { ChevronRight } from "lucide-react";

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

export default function AdminLayout() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();
  const { restaurant } = useRestaurant();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary text-lg">Carregando...</div>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (!isAdmin) return <Navigate to="/" replace />;

  const currentTitle = routeTitles[location.pathname] || "Painel Administrativo";
  const userInitial = user?.email?.[0]?.toUpperCase() || "U";

  const isOpen = restaurant ? isRestaurantOpen(
    (restaurant.working_hours as any) || [],
    restaurant.manually_closed || false
  ) : null;

  return (
    <ThermalPrinterProvider>
      <OrderNotificationProvider>
        <SidebarProvider>
          <div className="min-h-screen flex w-full">
            <AdminSidebar />
            <div className="flex-1 flex flex-col min-w-0">
              <header className="admin-header-gradient h-14 flex items-center px-4 md:px-6 gap-3 sticky top-0 z-10">
                <SidebarTrigger />
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span>Admin</span>
                  <ChevronRight className="h-3 w-3" />
                  <span className="text-foreground font-medium">{currentTitle}</span>
                </div>
                <div className="ml-auto flex items-center gap-3">
                  {isOpen !== null && (
                    <Badge variant={isOpen ? "default" : "secondary"} className={`text-[10px] h-5 gap-1 ${isOpen ? "bg-success/15 text-success border-success/30 hover:bg-success/20" : "bg-destructive/10 text-destructive border-destructive/30 hover:bg-destructive/15"}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${isOpen ? "bg-success animate-pulse" : "bg-destructive"}`} />
                      {isOpen ? "Aberto" : "Fechado"}
                    </Badge>
                  )}
                  <Avatar className="h-7 w-7">
                    <AvatarFallback className="text-[10px] bg-primary/10 text-primary font-semibold">{userInitial}</AvatarFallback>
                  </Avatar>
                </div>
              </header>
              <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-auto">
                <Outlet />
              </main>
            </div>
          </div>
        </SidebarProvider>
      </OrderNotificationProvider>
    </ThermalPrinterProvider>
  );
}
