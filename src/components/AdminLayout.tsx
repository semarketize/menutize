import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { OrderNotificationProvider } from "@/contexts/OrderNotificationContext";

const routeTitles: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/restaurant": "Configurações",
  "/admin/categories": "Categorias",
  "/admin/products": "Produtos",
  "/admin/orders": "Pedidos",
  "/admin/waiter": "Modo Garçom",
  "/admin/qrcodes": "QR Codes",
  "/admin/reports": "Relatórios",
  "/admin/preview": "Preview",
  "/admin/profile": "Meu Perfil",
};

export default function AdminLayout() {
  const { user, isAdmin, loading } = useAuth();
  const location = useLocation();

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

  return (
    <OrderNotificationProvider>
      <SidebarProvider>
        <div className="min-h-screen flex w-full">
          <AdminSidebar />
          <div className="flex-1 flex flex-col">
            <header className="h-14 flex items-center border-b bg-card px-4 gap-3">
              <SidebarTrigger />
              <div className="flex flex-col">
                <h2 className="text-sm font-semibold text-foreground leading-tight">{currentTitle}</h2>
                <span className="text-[11px] text-muted-foreground leading-tight">Painel Administrativo</span>
              </div>
            </header>
            <main className="flex-1 p-4 md:p-6 overflow-auto">
              <Outlet />
            </main>
          </div>
        </div>
      </SidebarProvider>
    </OrderNotificationProvider>
  );
}
