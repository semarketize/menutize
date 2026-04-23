export type AccessState =
  | "resolving"
  | "anonymous"
  | "super_admin"
  | "admin_requires_password_setup"
  | "admin_onboarding"
  | "admin_ready"
  | "authenticated_without_access";

interface AccessDestinationOptions {
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
}

export function getAccessDestination(
  accessState: AccessState,
  options: AccessDestinationOptions = {},
): string {
  const { isAdmin = false, isSuperAdmin = false } = options;

  if (accessState === "admin_requires_password_setup") {
    return "/reset-password?setup=1";
  }

  if (accessState === "authenticated_without_access") {
    return "/auth?denied=1";
  }

  if (isAdmin) {
    return "/admin";
  }

  if (isSuperAdmin || accessState === "super_admin") {
    return "/superadmin";
  }

  switch (accessState) {
    case "admin_onboarding":
    case "admin_ready":
      return "/admin";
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