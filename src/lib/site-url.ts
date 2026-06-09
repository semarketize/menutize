/**
 * Canonical production URL used for auth email redirects (reset password,
 * email confirmation). Lovable preview/sandbox origins like
 * `*.lovableproject.com` are ephemeral and 404 after a deploy, so links
 * sent by email must always point to the live deployed domain.
 */
export const PRODUCTION_SITE_URL = "https://menutize.minhavitrinedigital.com.br";

/**
 * Returns the best origin to use in auth email `redirectTo` URLs.
 * - In the browser, if the current origin is the production domain we keep it.
 * - Otherwise (preview, sandbox, localhost) we fall back to the canonical
 *   production URL so the email link is always reachable.
 */
export function getAuthRedirectOrigin(): string {
  if (typeof window === "undefined") return PRODUCTION_SITE_URL;
  try {
    const host = window.location.hostname;
    // Use current origin only for the live production domain.
    if (host === "menutize.minhavitrinedigital.com.br") {
      return window.location.origin;
    }
  } catch {
    // fall through
  }
  return PRODUCTION_SITE_URL;
}