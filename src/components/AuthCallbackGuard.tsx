import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

/**
 * Intercepta callbacks de autenticação (recovery / OTP expirado) ANTES de qualquer
 * outra rota decidir redirecionar. Garante que:
 *  - Link válido de recuperação => /reset-password (sem auto-login no painel).
 *  - Link expirado/inválido    => /reset-password?expired=1 (sem "acesso negado").
 */
export default function AuthCallbackGuard({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      setReady(true);
      return;
    }

    const { hash, search, pathname } = window.location;
    const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
    const queryParams = new URLSearchParams(search);

    const type = hashParams.get("type") || queryParams.get("type");
    const hasAccessToken = hashParams.has("access_token");
    const errorCode = hashParams.get("error_code") || queryParams.get("error_code");
    const error = hashParams.get("error") || queryParams.get("error");

    const isRecoveryCallback = type === "recovery" || (hasAccessToken && type === "recovery");
    const isExpiredLink =
      error === "access_denied" &&
      (errorCode === "otp_expired" || errorCode === "invalid_request" || errorCode === "unauthorized_client");

    if (isRecoveryCallback && pathname !== "/reset-password") {
      navigate(`/reset-password${hash}`, { replace: true });
      setReady(true);
      return;
    }

    if (isExpiredLink) {
      // Limpa hash de erro para não vazar info via Referer / histórico
      window.history.replaceState({}, "", "/reset-password?expired=1");
      navigate("/reset-password?expired=1", { replace: true });
      setReady(true);
      return;
    }

    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!ready) return null;
  return <>{children}</>;
}