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
  const initializedRef = useRef(false);

  const handleSession = useCallback(async (newSession: Session | null, isBackground = false) => {
    // Only show loading spinner during initial bootstrap
    if (!isBackground) {
      setLoading(true);
    }

    setSession(newSession);
    setUser(newSession?.user ?? null);

    if (newSession?.user) {
      try {
        const [adminRes, superRes] = await Promise.all([
          supabase.rpc("has_role", { _user_id: newSession.user.id, _role: "admin" }),
          supabase.rpc("has_role", { _user_id: newSession.user.id, _role: "super_admin" }),
        ]);
        setIsAdmin(!!adminRes.data);
        setIsSuperAdmin(!!superRes.data);
      } catch {
        setIsAdmin(false);
        setIsSuperAdmin(false);
      }
    } else {
      setIsAdmin(false);
      setIsSuperAdmin(false);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    // Listen first
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!initializedRef.current) return;

        // TOKEN_REFRESHED and INITIAL_SESSION should not trigger full loading state
        const isBackground = true; // after bootstrap, never show loading spinner
        await handleSession(session, isBackground);
      }
    );

    // Bootstrap
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      await handleSession(session, false);
      initializedRef.current = true;
    });

    return () => subscription.unsubscribe();
  }, [handleSession]);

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
