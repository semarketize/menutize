import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Lock, Eye, EyeOff, CheckCircle2 } from "lucide-react";
import logo from "@/assets/logo-menutize.png";
import LoadingScreen from "@/components/LoadingScreen";

export default function ResetPassword() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [isRecovery, setIsRecovery] = useState(false);
  const [checking, setChecking] = useState(true);
  const [isExpired, setIsExpired] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, refreshAccessState } = useAuth();
  const { toast } = useToast();
  const isSetupFlow = searchParams.get("setup") === "1";

  useEffect(() => {
    // Expired link: short-circuit, do not authenticate, no auto-login.
    if (searchParams.get("expired") === "1") {
      setIsExpired(true);
      setIsRecovery(false);
      setChecking(false);
      return;
    }

    if (isSetupFlow) {
      setIsRecovery(!!user);
      setChecking(false);
      return;
    }

    // Check hash immediately for type=recovery (synchronous, no race)
    const hash = window.location.hash;
    if (hash.includes("type=recovery") || hash.includes("access_token")) {
      setIsRecovery(true);
      setChecking(false);
    }

    // Listen for PASSWORD_RECOVERY event as a secondary signal
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsRecovery(true);
      }
      setChecking(false);
    });

    // Short fallback if neither signal fires
    const timer = setTimeout(() => setChecking(false), 800);

    return () => {
      subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, [isSetupFlow, user, searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      toast({ title: "Erro", description: "As senhas não coincidem.", variant: "destructive" });
      return;
    }

    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      toast({
        title: "Senha fraca",
        description: "Use no mínimo 8 caracteres, com letras e números.",
        variant: "destructive",
      });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password,
        data: isSetupFlow
          ? {
              ...(user?.user_metadata || {}),
              requires_password_setup: false,
            }
          : undefined,
      });
      if (error) throw error;
      setSuccess(true);

      if (isSetupFlow) {
        await supabase.auth.refreshSession();
        refreshAccessState();
        toast({ title: "Senha definida!", description: "Você será levado para o painel." });
        window.setTimeout(() => {
          navigate("/admin", { replace: true });
        }, 400);
      } else {
        // Revoga a sessão temporária criada pelo link de recuperação em
        // todos os dispositivos. Obriga login normal com a nova senha.
        try {
          await supabase.auth.signOut({ scope: "global" });
        } catch {
          // ignore — mesmo sem global, fluxo segue para /auth
        }
        toast({
          title: "Senha atualizada!",
          description: "Faça login novamente com sua nova senha.",
        });
        window.setTimeout(() => {
          navigate("/auth", { replace: true });
        }, 600);
      }
    } catch (error: any) {
      toast({ title: "Erro ao redefinir senha", description: error.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return <LoadingScreen message="Verificando acesso..." />;
  }

  if (!isRecovery && !checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md border-border/50 shadow-lg">
          <CardHeader className="text-center">
            <img src={logo} alt="Menutize" className="h-12 mx-auto mb-4" />
            <CardTitle className="text-xl text-foreground">
              {isExpired ? "Link de recuperação expirado" : "Link inválido ou expirado"}
            </CardTitle>
            <CardDescription>
               {isSetupFlow
                 ? "Faça login novamente para concluir a definição da sua senha inicial."
                 : "Solicite um novo link de recuperação na página de login. Por segurança, links antigos não funcionam mais."}
            </CardDescription>
          </CardHeader>
          <CardContent>
             <Button className="w-full" onClick={() => navigate("/auth", { replace: true })}>
               Voltar ao login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md border-border/50 shadow-lg">
        <CardHeader className="text-center">
          <img src={logo} alt="Menutize" className="h-12 mx-auto mb-4" />
          {success ? (
            <>
              <CheckCircle2 className="h-16 w-16 text-primary mx-auto mb-4" />
               <CardTitle className="text-2xl font-bold text-foreground">Senha atualizada!</CardTitle>
              <CardDescription>
                 {isSetupFlow
                   ? "Sua senha definitiva foi salva. Você será levado para a configuração inicial do painel."
                   : "Sua senha foi atualizada com sucesso. Você será redirecionado para o login..."}
              </CardDescription>
            </>
          ) : (
            <>
               <CardTitle className="text-2xl font-bold text-foreground">
                 {isSetupFlow ? "Defina sua senha" : "Redefinir senha"}
               </CardTitle>
               <CardDescription>
                 {isSetupFlow ? "Antes de entrar no painel, crie sua senha definitiva." : "Digite sua nova senha abaixo"}
               </CardDescription>
            </>
          )}
        </CardHeader>
        {!success && (
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="Nova senha (mín. 8, letras e números)"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  className="pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  placeholder="Confirme a nova senha"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={8}
                  className="pl-10"
                />
              </div>
              <Button type="submit" className="w-full h-11 text-base font-semibold" disabled={submitting}>
                {submitting ? "Salvando..." : "Redefinir senha"}
              </Button>
            </form>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
