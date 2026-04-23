import { Navigate, Outlet, useLocation, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { SuperAdminSidebar } from "@/components/SuperAdminSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import LoadingScreen from "@/components/LoadingScreen";
import { getAccessDestination, isResolvedAccessState } from "@/lib/access-state";
import { Button } from "@/components/ui/button";
import { ArrowLeftRight, Shield } from "lucide-react";

export default function SuperAdminLayout() {
  const { user, isAdmin, isSuperAdmin, loading, accessState } = useAuth();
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
  if (!isSuperAdmin) return <Navigate to={getAccessDestination(accessState, { isAdmin, isSuperAdmin })} replace />;

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <SuperAdminSidebar />
        <div className="flex-1 flex flex-col">
          <header className="border-b bg-card/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/80 md:px-6">
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <SidebarTrigger className="mt-1" />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    <Shield className="h-3.5 w-3.5 text-primary" />
                    Gestão global da plataforma
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-foreground md:text-xl">Painel Super Administrativo</h2>
                  <p className="text-sm text-muted-foreground">Monitore a operação geral e troque de contexto sempre que precisar.</p>
                </div>
              </div>
              {isAdmin && (
                <Button variant="outline" size="sm" asChild>
                  <Link to="/admin">
                    <ArrowLeftRight className="h-4 w-4" />
                    Painel do Restaurante
                  </Link>
                </Button>
              )}
            </div>
          </header>
          <main className="flex-1 overflow-auto p-4 md:p-6 lg:p-8">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
