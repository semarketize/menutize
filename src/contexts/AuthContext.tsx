import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextType {
  session: Session | null;
  user: User | null;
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
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [hasRestaurant, setHasRestaurant] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const [accessVersion, setAccessVersion] = useState(0);
  const roleUserIdRef = useRef<string | null>(null);

  const handleSession = useCallback((newSession: Session | null) => {
    setSession(newSession);
    setUser(newSession?.user ?? null);
  }, []);

  const requiresPasswordSetup = !!user?.user_metadata?.requires_password_setup;
  const needsOnboarding = !!user && isAdmin && !hasRestaurant;
  const refreshAccessState = useCallback(() => {
    setAccessVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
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

    let cancelled = false;

    const syncRoles = async () => {
      const currentUserId = user?.id ?? null;

      if (!currentUserId) {
        roleUserIdRef.current = null;
        setIsAdmin(false);
        setIsSuperAdmin(false);
        setHasRestaurant(false);
        setLoading(false);
        return;
      }

      if (roleUserIdRef.current !== currentUserId) {
        setLoading(true);
      }

      try {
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
          const { data: restaurant, error: restaurantError } = await supabase
            .from("restaurants")
            .select("id")
            .eq("owner_id", currentUserId)
            .maybeSingle();

          if (cancelled) return;

          if (restaurantError) {
            setHasRestaurant(false);
          } else {
            setHasRestaurant(!!restaurant?.id);
          }
        } else {
          setHasRestaurant(false);
        }
      } catch {
        if (cancelled) return;

        setIsAdmin(false);
        setIsSuperAdmin(false);
        setHasRestaurant(false);
      } finally {
        if (cancelled) return;

        roleUserIdRef.current = currentUserId;
        setLoading(false);
      }
    };

    void syncRoles();

    return () => {
      cancelled = true;
    };
  }, [accessVersion, authInitialized, user?.id]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ session, user, isAdmin, isSuperAdmin, hasRestaurant, needsOnboarding, requiresPasswordSetup, loading, refreshAccessState, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
