import { useEffect } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { getAccessDestination } from "@/lib/access-state";
import LoadingScreen from "@/components/LoadingScreen";

export default function Index() {
  const { accessState, isAdmin, isSuperAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const target = getAccessDestination(accessState, { isAdmin, isSuperAdmin });

  useEffect(() => {
    if (loading) return;
    navigate(target, { replace: true });
  }, [loading, navigate, target]);

  if (loading) {
    return <LoadingScreen message="Verificando acesso..." />;
  }

  return <Navigate to={target} replace />;
}
