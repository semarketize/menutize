import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { SuperAdminSidebar } from "@/components/SuperAdminSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import LoadingScreen from "@/components/LoadingScreen";
import { getAccessDestination, isResolvedAccessState } from "@/lib/access-state";

export default function SuperAdminLayout() {
  const { user, isSuperAdmin, loading, accessState } = useAuth();
  const location = useLocation();

  if (loading || !isResolvedAccessState(accessState)) {
    return <LoadingScreen message="Verificando acesso..." />;
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (!isSuperAdmin && location.pathname === "/superadmin/whatsapp-strategy") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-6">
        <div className="w-full max-w-lg rounded-md border border-border bg-card p-6 text-center shadow-sm">
          <h1 className="text-xl font-semibold text-foreground">Acesso restrito</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            A aba Estratégia WhatsApp é exclusiva para superadministradores.
          </p>
        </div>
      </div>
    );
  }
  if (!isSuperAdmin) return <Navigate to={getAccessDestination(accessState)} replace />;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <SuperAdminSidebar />
        <div className="flex-1 flex flex-col">
          <header className="h-14 flex items-center border-b bg-card px-4">
            <SidebarTrigger className="mr-4" />
            <h2 className="text-lg font-semibold text-foreground">
              🛡️ Painel Super Administrativo
            </h2>
          </header>
          <main className="flex-1 p-6 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
