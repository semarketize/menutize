import { useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useCustomDomain } from "@/hooks/useCustomDomain";
import { slugOrIdOf } from "@/lib/custom-domain-resolver";
import LoadingScreen from "@/components/LoadingScreen";

/**
 * Quando o visitante abre um domínio próprio de restaurante (ex: cardapio.pizzaria.com.br),
 * o SPA redireciona internamente `/` para `/menu/<slug>/delivery`. Rotas admin acessadas
 * por engano num domínio próprio são redirecionadas para a plataforma.
 */
export default function CustomDomainRouter({ children }: { children: React.ReactNode }) {
  const { loading, resolution } = useCustomDomain();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (loading || !resolution) return;
    const path = location.pathname;
    const passthrough =
      path.startsWith("/menu/") ||
      path.startsWith("/waiter/") ||
      path.startsWith("/kitchen/") ||
      path === "/reset-password" ||
      path === "/termos" ||
      path === "/privacidade" ||
      path === "/reembolso";
    if (passthrough) return;

    if (path.startsWith("/admin") || path.startsWith("/superadmin") || path === "/auth") {
      window.location.href = `https://menutize.minhavitrinedigital.com.br${path}${location.search}`;
      return;
    }
    if (path === "/") {
      navigate(`/menu/${slugOrIdOf(resolution)}/delivery${location.search}`, { replace: true });
    }
  }, [loading, resolution, location.pathname, location.search, navigate]);

  if (loading) return <LoadingScreen message="Carregando cardápio..." />;
  return <>{children}</>;
}