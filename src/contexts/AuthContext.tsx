import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AccessState } from "@/lib/access-state";
import { getAuthRedirectOrigin } from "@/lib/site-url";

type AuthSyncMode = "blocking" | "background";

interface AuthContextType {
  session: Session | null;
  user: User | null;
  accessState: AccessState;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  hasRestaurant: boolean;
  needsOnboarding: boolean;
  requiresPasswordSetup: boolean;
  loading: boolean;
  refreshAccessState: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  signOutEverywhere: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [accessState, setAccessState] = useState<AccessState>("resolving");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [hasRestaurant, setHasRestaurant] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [accessVersion, setAccessVersion] = useState(0);
  const [isAccessRefreshing, setIsAccessRefreshing] = useState(false);
  const roleUserIdRef = useRef<string | null>(null);
  const resolvedUserIdRef = useRef<string | null>(null);
  const syncedInvitesRef = useRef<Set<string>>(new Set());
  const syncModeRef = useRef<AuthSyncMode>("blocking");

  const handleSession = useCallback((newSession: Session | null) => {
    setSession(newSession);
    setUser(newSession?.user ?? null);
  }, []);

  const requiresPasswordSetup = accessState === "admin_requires_password_setup";
  const needsOnboarding = accessState === "admin_onboarding";
  const refreshAccessState = useCallback(() => {
    setAccessVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      syncModeRef.current = authInitialized ? "background" : "blocking";
      handleSession(nextSession);
    });

    supabase.auth.getSession()
      .then(({ data: { session } }) => {
        if (!isMounted) return;
        handleSession(session);
      })
      .catch(() => {
        if (!isMounted) return;
        handleSession(null);
      })
      .finally(() => {
        if (!isMounted) return;
        setAuthInitialized(true);
      });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [handleSession]);

  useEffect(() => {
    if (!authInitialized) return;

    const currentUserId = user?.id ?? null;

    if (resolvedUserIdRef.current !== currentUserId) {
      resolvedUserIdRef.current = currentUserId;
      roleUserIdRef.current = null;
      const isUserSwitch = resolvedUserIdRef.current !== null && resolvedUserIdRef.current !== currentUserId;
      if (syncModeRef.current === "blocking" || isUserSwitch) {
        setAccessState("resolving");
        setLoading(true);
      } else {
        setIsAccessRefreshing(true);
      }
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setHasRestaurant(false);
    }

    if (!currentUserId) {
      setAccessState("anonymous");
      setLoading(false);
      return;
    }

    let cancelled = false;

    const syncRoles = async () => {
      const shouldBlock = syncModeRef.current === "blocking" || roleUserIdRef.current !== currentUserId;
      if (shouldBlock) {
        setLoading(true);
      } else {
        setIsAccessRefreshing(true);
      }

      try {
        const requiresPasswordSetupNext = !!user?.user_metadata?.requires_password_setup;
        const invitedBySuperAdmin = !!user?.user_metadata?.invited_by_super_admin;
        const [adminRes, superRes] = await Promise.all([
          supabase.rpc("has_role", { _user_id: currentUserId, _role: "admin" }),
          supabase.rpc("has_role", { _user_id: currentUserId, _role: "super_admin" }),
        ]);

        if (cancelled) return;

        const nextIsAdmin = !!adminRes.data;
        const nextIsSuperAdmin = !!superRes.data;

        setIsAdmin(nextIsAdmin);
        setIsSuperAdmin(nextIsSuperAdmin);

        if (nextIsAdmin) {
          syncedInvitesRef.current.delete(currentUserId);
          const { data: restaurant, error: restaurantError } = await supabase
            .from("restaurants")
            .select("id")
            .eq("owner_id", currentUserId)
            .maybeSingle();

          if (cancelled) return;

          if (restaurantError) {
            setHasRestaurant(false);
            setAccessState(requiresPasswordSetupNext ? "admin_requires_password_setup" : "admin_onboarding");
          } else {
            const nextHasRestaurant = !!restaurant?.id;
            setHasRestaurant(nextHasRestaurant);
            if (requiresPasswordSetupNext) {
              setAccessState("admin_requires_password_setup");
            } else {
              setAccessState(nextHasRestaurant ? "admin_ready" : "admin_onboarding");
            }
          }
        } else {
          if (invitedBySuperAdmin && !syncedInvitesRef.current.has(currentUserId)) {
            syncedInvitesRef.current.add(currentUserId);
            const { data, error } = await supabase.functions.invoke("admin-users", {
              method: "POST",
              body: { action: "sync_access" },
            });

            if (!cancelled && !error && data?.success) {
              refreshAccessState();
              return;
            }
          }

          setHasRestaurant(false);
          setAccessState(nextIsSuperAdmin ? "super_admin" : "authenticated_without_access");
        }
      } catch {
        if (cancelled) return;

        setIsAdmin(false);
        setIsSuperAdmin(false);
        setHasRestaurant(false);
        setAccessState("authenticated_without_access");
      } finally {
        if (cancelled) return;

        roleUserIdRef.current = currentUserId;
        setLoading(false);
        setIsAccessRefreshing(false);
        syncModeRef.current = "background";
      }
    };

    void syncRoles();

    return () => {
      cancelled = true;
    };
  }, [accessVersion, authInitialized, refreshAccessState, user, user?.id, user?.user_metadata?.requires_password_setup]);

  const signIn = async (email: string, password: string) => {
    syncModeRef.current = "blocking";
    setAccessState("resolving");
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (err) {
      // Falha de credenciais não dispara onAuthStateChange — liberar UI manualmente.
      setAccessState("anonymous");
      setLoading(false);
      syncModeRef.current = "background";
      throw err;
    }
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: getAuthRedirectOrigin() },
    });
    if (error) throw error;
  };

  const signOut = async () => {
    syncModeRef.current = "blocking";
    setAccessState("resolving");
    setLoading(true);
    try {
      await supabase.auth.signOut();
    } catch (err) {
      setAccessState("anonymous");
      setLoading(false);
      syncModeRef.current = "background";
      throw err;
    }
  };

  // Encerra a sessão em TODOS os dispositivos (revoga refresh tokens globais).
  const signOutEverywhere = async () => {
    syncModeRef.current = "blocking";
    setAccessState("resolving");
    setLoading(true);
    try {
      await supabase.auth.signOut({ scope: "global" });
    } catch (err) {
      setAccessState("anonymous");
      setLoading(false);
      syncModeRef.current = "background";
      throw err;
    }
  };

  return (
    <AuthContext.Provider value={{ session, user, accessState, isAdmin, isSuperAdmin, hasRestaurant, needsOnboarding, requiresPasswordSetup, loading: loading && !isAccessRefreshing, refreshAccessState, signIn, signUp, signOut, signOutEverywhere }}>
      {children}
    </AuthContext.Provider>
  );
}
