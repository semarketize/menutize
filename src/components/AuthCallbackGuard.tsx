import { useEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";

/**
 * Intercepts Supabase auth callbacks (password recovery + expired/invalid OTP)
 * BEFORE any route renders. Prevents:
 *  - auto-login through a recovery link
 *  - landing on /auth?denied=1 after an expired link
 *  - tokens being kept in the URL history/referrer
 *
 * Valid recovery → /reset-password (keeps hash so Supabase can establish recovery session)
 * Expired/invalid → /reset-password?expired=1 (URL cleaned, no token leakage)
 */
export default function AuthCallbackGuard({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;

    const hash = window.location.hash || "";
    const search = window.location.search || "";
    const path = window.location.pathname || "/";

    // Parse both hash (#a=b&c=d) and query (?a=b)
    const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
    const queryParams = new URLSearchParams(search);

    const get = (key: string) => hashParams.get(key) ?? queryParams.get(key);

    const type = get("type");
    const errorCode = get("error_code");
    const error = get("error");
    const hasAccessToken = !!hashParams.get("access_token");
    const hasRecoveryHint = type === "recovery" || hasAccessToken;
    const isExpired =
      errorCode === "otp_expired" ||
      error === "access_denied" ||
      (get("error_description") || "").toLowerCase().includes("expired");

    if (!hasRecoveryHint && !isExpired) return;

    handledRef.current = true;

    if (isExpired) {
      // Strip tokens/errors from URL to avoid leaking via history/referrer.
      window.history.replaceState(null, "", "/reset-password?expired=1");
      if (path !== "/reset-password") {
        navigate("/reset-password?expired=1", { replace: true });
      }
      return;
    }

    // Valid recovery callback. Keep hash so supabase-js can pick up tokens
    // and emit PASSWORD_RECOVERY; just force the route to reset-password.
    if (path !== "/reset-password") {
      navigate({ pathname: "/reset-password", hash: window.location.hash, search: "" }, { replace: true });
    }
  }, [navigate, location.pathname]);

  return <>{children}</>;
}