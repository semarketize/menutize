import { createContext, useContext, useEffect, useState, useCallback, useRef, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface AuthContextType {
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  loading: boolean;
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
  const [loading, setLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);
  const roleUserIdRef = useRef<string | null>(null);

  const handleSession = useCallback((newSession: Session | null) => {
    setSession(newSession);
    setUser(newSession?.user ?? null);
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

        setIsAdmin(!!adminRes.data);
        setIsSuperAdmin(!!superRes.data);
      } catch {
        if (cancelled) return;

        setIsAdmin(false);
        setIsSuperAdmin(false);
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
  }, [authInitialized, user?.id]);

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
    <AuthContext.Provider value={{ session, user, isAdmin, isSuperAdmin, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
