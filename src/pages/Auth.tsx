import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import LoadingScreen from "@/components/LoadingScreen";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, ArrowLeft, Eye, EyeOff } from "lucide-react";
import logo from "@/assets/logo-menutize.png";
import { getAccessDestination, isResolvedAccessState } from "@/lib/access-state";
import { getAuthRedirectOrigin } from "@/lib/site-url";

type AuthView = "login" | "forgot";

export default function Auth() {
  const [view, setView] = useState<AuthView>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { user, accessState, isAdmin, isSuperAdmin, loading, signIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const denied = searchParams.get("denied") === "1";
  const isInvitedAdmin = !!user?.user_metadata?.invited_by_super_admin;

  useEffect(() => {
    if (loading || !isResolvedAccessState(accessState)) return;
    if (user && accessState !== "anonymous") {
      navigate(getAccessDestination(accessState, { isAdmin, isSuperAdmin }), { replace: true });
    }
  }, [accessState, isAdmin, isSuperAdmin, loading, navigate, user]);

  const translateAuthError = (message?: string): string => {
    if (!message) return "Não foi possível entrar. Tente novamente.";
    const msg = message.toLowerCase();
    if (msg.includes("invalid login") || msg.includes("invalid credentials")) {
      return "Email ou senha incorretos. Verifique seus dados e tente novamente.";
    }
    if (msg.includes("email not confirmed")) {
      return "Confirme seu email antes de entrar.";
    }
    if (msg.includes("too many")) {
      return "Muitas tentativas. Aguarde alguns instantes e tente novamente.";
    }
    if (msg.includes("network") || msg.includes("failed to fetch")) {
      return "Falha de conexão. Verifique sua internet e tente novamente.";
    }
    return message;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (error: any) {
      toast({
        title: "Erro ao entrar",
        description: translateAuthError(error?.message),
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };




  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    // Rate limit no cliente para reduzir enumeração de emails
    try {
      const key = "menutize_pwreset_attempts";
      const now = Date.now();
      const raw = localStorage.getItem(key);
      const data = raw ? JSON.parse(raw) as { count: number; firstAt: number } : { count: 0, firstAt: now };
      const windowMs = 10 * 60 * 1000; // 10 min
      const maxAttempts = 5;
      if (now - data.firstAt > windowMs) {
        data.count = 0;
        data.firstAt = now;
      }
      if (data.count >= maxAttempts) {
        toast({
          title: "Muitas tentativas",
          description: "Aguarde alguns minutos antes de pedir outro link de recuperação.",
          variant: "destructive",
        });
        return;
      }
      data.count += 1;
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
    setSubmitting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${getAuthRedirectOrigin()}/reset-password`,
      });
      if (error) throw error;
      toast({
        title: "Verifique seu email",
        description: "Se houver uma conta com esse endereço, enviaremos um link para redefinir a senha.",
      });
      setView("login");
    } catch (error: any) {
      // Mensagem genérica para não vazar existência da conta
      toast({
        title: "Verifique seu email",
        description: "Se houver uma conta com esse endereço, enviaremos um link para redefinir a senha.",
      });
      setView("login");
    } finally {
      setSubmitting(false);
    }
  };

  // Só mostra a tela de "verificando acesso" quando já existe um usuário autenticado
  // e estamos resolvendo o tipo de acesso. Em tentativas de login (sem usuário ainda)
  // mantemos o formulário visível para que erros de credenciais apareçam imediatamente.
  if (user && (loading || !isResolvedAccessState(accessState))) {
    return <LoadingScreen message="Verificando acesso..." />;
  }

  return (
    <div className="min-h-screen flex bg-background">
      {/* Left side - decorative */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary relative overflow-hidden items-center justify-center">
        <div className="absolute inset-0 bg-gradient-to-br from-primary via-accent to-primary opacity-90" />
        <div className="relative z-10 text-center px-12 max-w-md">
          <img src={logo} alt="Menutize" className="h-16 mx-auto mb-8 brightness-0 invert" />
          <h2 className="text-3xl font-bold text-primary-foreground mb-4">
            Gerencie seu restaurante de forma simples
          </h2>
          <p className="text-primary-foreground/80 text-lg">
            Cardápio digital, pedidos online, entregas e muito mais em uma única plataforma.
          </p>
        </div>
        {/* Decorative circles */}
        <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-primary-foreground/10 rounded-full" />
        <div className="absolute -top-10 -right-10 w-48 h-48 bg-primary-foreground/5 rounded-full" />
        <div className="absolute top-1/3 -left-8 w-32 h-32 bg-primary-foreground/5 rounded-full" />
      </div>

      {/* Right side - form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <img src={logo} alt="Menutize" className="h-12 mx-auto mb-2" />
          </div>

          {view === "login" && (
            <Card className="border-border/50 shadow-lg">
              <CardHeader className="text-center pb-4">
                <CardTitle className="text-2xl font-bold text-foreground">Bem-vindo de volta</CardTitle>
                <CardDescription>Entre com suas credenciais para acessar o painel</CardDescription>
              </CardHeader>
              <CardContent>
                {denied && (
                  <div className="mb-4 rounded-md border border-border bg-muted px-3 py-2 text-sm text-muted-foreground">
                    {isInvitedAdmin
                      ? "Sua conta foi criada pelo Super Admin, mas a liberação do painel ainda não terminou. Tente entrar novamente em alguns segundos."
                      : "Sua conta está autenticada, mas ainda não possui acesso liberado ao painel."}
                  </div>
                )}
                <form onSubmit={handleLogin} className="space-y-4">
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="email"
                      placeholder="Seu email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="pl-10"
                    />
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type={showPassword ? "text" : "password"}
                      placeholder="Sua senha"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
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

                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="text-sm text-primary hover:underline font-medium"
                      onClick={() => setView("forgot")}
                    >
                      Esqueci minha senha
                    </button>
                  </div>

                  <Button type="submit" className="w-full h-11 text-base font-semibold" disabled={submitting}>
                    {submitting ? "Entrando..." : "Entrar"}
                  </Button>
                </form>

                <div className="relative my-6">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card px-2 text-muted-foreground">ou</span>
                  </div>
                </div>

                <p className="text-center text-sm text-muted-foreground">
                  Quer criar uma conta?{" "}
                  <a
                    href="https://wa.me/5575992794737"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline font-semibold"
                  >
                    Fale com nosso time no WhatsApp
                  </a>
                </p>
              </CardContent>
            </Card>
          )}



          {view === "forgot" && (
            <Card className="border-border/50 shadow-lg">
              <CardHeader className="text-center pb-4">
                <button
                  type="button"
                  onClick={() => setView("login")}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors mb-4"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar ao login
                </button>
                <CardTitle className="text-2xl font-bold text-foreground">Esqueceu a senha?</CardTitle>
                <CardDescription>
                  Digite seu email e enviaremos um link para redefinir sua senha
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleForgotPassword} className="space-y-4">
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="email"
                      placeholder="Seu email cadastrado"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className="pl-10"
                    />
                  </div>
                  <Button type="submit" className="w-full h-11 text-base font-semibold" disabled={submitting}>
                    {submitting ? "Enviando..." : "Enviar link de recuperação"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          <p className="text-center text-xs text-muted-foreground mt-6">
            Ao continuar, você concorda com nossos{" "}
            <Link to="/termos" className="underline underline-offset-2 hover:text-foreground">Termos de Uso</Link>
            {" "}e{" "}
            <Link to="/privacidade" className="underline underline-offset-2 hover:text-foreground">Política de Privacidade</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
