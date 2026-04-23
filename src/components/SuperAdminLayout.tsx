import { Navigate, Outlet, useLocation, Link } from "react-router-dom";
import { Suspense } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { SuperAdminSidebar } from "@/components/SuperAdminSidebar";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import LoadingScreen from "@/components/LoadingScreen";
import { getAccessDestination, isResolvedAccessState } from "@/lib/access-state";
import { Button } from "@/components/ui/button";
import RouteContentFallback from "@/components/RouteContentFallback";
import { ArrowLeftRight, Shield, Sparkles, Activity, Workflow } from "lucide-react";

export default function SuperAdminLayout() {
  const { user, isAdmin, isSuperAdmin, loading, accessState } = useAuth();
  const location = useLocation();
  const hasResolvedUser = !!user && isResolvedAccessState(accessState);

  if (!hasResolvedUser && (loading || !isResolvedAccessState(accessState))) {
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
          <header className="admin-header-gradient sticky top-0 z-20 px-4 py-4 backdrop-blur supports-[backdrop-filter]:bg-card/85 md:px-6">
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <SidebarTrigger className="mt-1 border border-border bg-background" />
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                    <Shield className="h-3.5 w-3.5 text-primary" />
                    Gestão global da plataforma
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-foreground md:text-xl">Painel Super Administrativo</h2>
                  <p className="text-sm text-muted-foreground">Monitore saúde operacional, pendências críticas e crescimento da plataforma em um só lugar.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <div className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      Fluxos orientados por prioridade
                    </div>
                    <div className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                      <Activity className="h-3.5 w-3.5 text-primary" />
                      Alertas, operação e governança
                    </div>
                    <div className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground">
                      <Workflow className="h-3.5 w-3.5 text-primary" />
                      Cockpit executivo da rede
                    </div>
                  </div>
                </div>
              </div>
              {isAdmin && (
                <Button variant="outline" size="sm" asChild className="shadow-sm">
                  <Link to="/admin">
                    <ArrowLeftRight className="h-4 w-4" />
                    Painel do Restaurante
                  </Link>
                </Button>
              )}
            </div>
          </header>
          <main className="flex-1 overflow-auto bg-background/50 p-4 md:p-6 lg:p-8">
            <Suspense fallback={<RouteContentFallback compact />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
