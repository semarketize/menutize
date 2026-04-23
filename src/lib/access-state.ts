export type AccessState =
  | "resolving"
  | "anonymous"
  | "super_admin"
  | "admin_requires_password_setup"
  | "admin_onboarding"
  | "admin_ready"
  | "authenticated_without_access";

export function getAccessDestination(accessState: AccessState): string {
  switch (accessState) {
    case "super_admin":
      return "/superadmin";
    case "admin_requires_password_setup":
      return "/reset-password?setup=1";
    case "admin_onboarding":
    case "admin_ready":
      return "/admin";
    case "authenticated_without_access":
      return "/auth?denied=1";
    case "anonymous":
    case "resolving":
    default:
      return "/auth";
  }
}

export function isAdminAccessState(accessState: AccessState): boolean {
  return accessState === "admin_requires_password_setup"
    || accessState === "admin_onboarding"
    || accessState === "admin_ready";
}

export function isResolvedAccessState(accessState: AccessState): boolean {
  return accessState !== "resolving";
}