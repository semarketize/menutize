import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Progress } from "@/components/ui/progress";
import {
  ArrowLeft,
  RefreshCw,
  Unplug,
  MessageSquare,
  AlertCircle,
  AlertTriangle,
  Copy,
  CheckCircle2,
  ShieldCheck,
  ChevronDown,
  CircleCheckBig,
  Loader2,
  Radio,
} from "lucide-react";
import { toast } from "sonner";
import { WhatsAppEmbeddedSignup } from "@/components/admin/WhatsAppEmbeddedSignup";
import {
  createInitialWhatsAppSignupState,
  type WhatsAppConnectionStep,
  type WhatsAppEmbeddedSignupState,
} from "@/components/admin/whatsappEmbeddedSignup.types";
import { cn } from "@/lib/utils";

const ORDER_STATUSES = [
  { key: "pending", label: "Pendente" },
  { key: "confirmed", label: "Confirmado" },
  { key: "preparing", label: "Em preparo" },
  { key: "ready", label: "Pronto" },
  { key: "out_for_delivery", label: "Saiu p/ entrega" },
  { key: "delivered", label: "Entregue" },
  { key: "cancelled", label: "Cancelado" },
];

const FLOW_ORDER: WhatsAppConnectionStep[] = ["prepare", "login", "number", "connect", "sync"];
const STEP_LABELS: Record<WhatsAppConnectionStep, string> = {
  prepare: "Preparar conta",
  login: "Entrar com Facebook",
  number: "Escolher e confirmar número",
  connect: "Conectar à plataforma",
  sync: "Sincronizar templates e conversas",
};

export default function WhatsAppApi() {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [monthlyUtilityConversations, setMonthlyUtilityConversations] = useState("900");
  const [monthlyMarketingConversations, setMonthlyMarketingConversations] = useState("500");
  const [signupState, setSignupState] = useState<WhatsAppEmbeddedSignupState>(() => createInitialWhatsAppSignupState());
  const {
    integration, integrationLoading,
    templates, templatesLoading,
    statusConfig,
    exchangeCode, disconnect, syncTemplates, upsertStatusConfig,
    isConnected,
  } = useWhatsAppIntegration();

  const webhookUrl = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/whatsapp-webhook`;

  const copy = (txt: string, label: string) => {
    navigator.clipboard.writeText(txt);
    toast.success(`${label} copiado!`);
  };

  const getConfigForStatus = (status: string) => statusConfig.find((c: any) => c.order_status === status);

  const activeStep = (() => {
    if (isConnected) return syncTemplates.isPending ? "sync" : "sync";
    if (exchangeCode.isPending) return "connect";
    if (signupState.status === "connecting") return "connect";
    return signupState.currentStep;
  })();

  const completedSteps = useMemo(() => {
    const steps = [...signupState.completedSteps];
    if (signupState.hasCode) steps.push("login");
    if (signupState.hasPhoneNumberId && signupState.hasWabaId) steps.push("number");
    if (isConnected) steps.push("prepare", "login", "number", "connect");
    if (isConnected && (templates.length > 0 || syncTemplates.isSuccess || !syncTemplates.isPending)) steps.push("sync");
    return Array.from(new Set(steps));
  }, [isConnected, signupState, syncTemplates.isPending, syncTemplates.isSuccess, templates.length]);

  const activeIndex = FLOW_ORDER.indexOf(activeStep);
  const completedCount = completedSteps.length;
  const progressValue = isConnected
    ? 100
    : Math.max(10, Math.round(((Math.max(activeIndex, 0) + (exchangeCode.isPending || syncTemplates.isPending ? 0.5 : 0)) / (FLOW_ORDER.length - 1)) * 100));

  const nextAction = (() => {
    if (isConnected) {
      return templates.length > 0
        ? "Número conectado e templates sincronizados. Agora você pode ligar automações e começar a usar as conversas."
        : "Número conectado. Se ainda não houver templates, sincronize agora ou crie os templates utilitários na Meta.";
    }
    if (exchangeCode.isPending) return "Aguarde enquanto confirmamos o número com a plataforma e sincronizamos a conta.";
    if (signupState.diagnosticMessage) return signupState.diagnosticMessage;
    return signupState.helperMessage || "Clique para começar o assistente oficial e siga até a confirmação final do número.";
  })();

  const scenarioCards = [
    {
      title: "Já usa WhatsApp Business",
      description: "O restaurante entra com a própria conta, escolhe o número que já usa e conclui a verificação no assistente oficial.",
    },
    {
      title: "Vai cadastrar um número novo",
      description: "O assistente também permite cadastrar e validar um número novo para ativar automações, templates e conversas.",
    },
  ];

  const utilityConversations = Number(monthlyUtilityConversations) || 0;
  const marketingConversations = Number(monthlyMarketingConversations) || 0;

  const pricingAssumptions = {
    officialUtility: 0.05,
    officialMarketing: 0.4,
    twilioUtility: 0.09,
    twilioMarketing: 0.46,
    zapiPlan: 99.99,
  };

  const simulationRows = [
    {
      provider: "API oficial",
      tone: "success" as const,
      riskLabel: "Baixo risco estrutural",
      complianceLabel: "Operação dentro da política oficial",
      setupLabel: "Mais lenta no começo",
      monthlyEstimate:
        utilityConversations * pricingAssumptions.officialUtility +
        marketingConversations * pricingAssumptions.officialMarketing,
      pricingNote: "Cobrança por conversa; valores aqui são referência conservadora para Brasil e podem variar por categoria e janela.",
      riskReality:
        "Se a conta estiver regular e os templates forem aprovados, o risco de banimento por usar o canal em si é baixo. O que ainda pode acontecer é bloqueio de qualidade ou limitação por reclamação, volume ruim ou conteúdo inadequado.",
      ownership: "Sim, usando o número do próprio restaurante com vínculo oficial.",
    },
    {
      provider: "Twilio",
      tone: "default" as const,
      riskLabel: "Baixo risco estrutural",
      complianceLabel: "Oficial, com intermediação",
      setupLabel: "Média",
      monthlyEstimate:
        utilityConversations * pricingAssumptions.twilioUtility +
        marketingConversations * pricingAssumptions.twilioMarketing,
      pricingNote: "Normalmente soma taxa do provedor + custo oficial da conversa; a vantagem é reduzir parte da complexidade de implantação.",
      riskReality:
        "O risco operacional fica próximo ao oficial porque continua sendo trilho aprovado. A diferença é custo maior e dependência do provedor para suporte, billing e algumas regras do canal.",
      ownership: "Sim, em geral com número do restaurante, dependendo do onboarding aprovado no provedor.",
    },
    {
      provider: "Z-API",
      tone: "warning" as const,
      riskLabel: "Risco moderado a alto",
      complianceLabel: "Fora da política oficial",
      setupLabel: "Rápida",
      monthlyEstimate: pricingAssumptions.zapiPlan,
      pricingNote: "Em geral cobra assinatura fixa por número/conexão. O barato pode sair caro se houver bloqueio, queda de sessão ou necessidade de trocar número.",
      riskReality:
        "Na prática, pode funcionar e muita operação usa no curto prazo. Mas o risco real não é teórico: existe chance de desconexão, exigência de novo pareamento, bloqueio temporário e até perda do número, principalmente se houver volume, automação promocional agressiva ou padrão de uso incomum.",
      ownership: "Sim, com o número do restaurante, mas via sessão não oficial.",
    },
  ];

  const complianceComparison = [
    {
      provider: "API oficial",
      profile: "Mais segura para operação estável e escala",
      banRisk: "Baixo, desde que a operação siga qualidade, opt-in e template aprovado",
      compliance: "Alta",
      ownership: "Número do próprio restaurante com vínculo oficial",
      setup: "Mais burocrático no início",
      recommendation: "Melhor rota para produto recorrente e menor chance de perder canal",
      tone: "success" as const,
    },
    {
      provider: "Twilio",
      profile: "Oficial com onboarding mais comercial e menos peso técnico próprio",
      banRisk: "Baixo, próximo ao oficial",
      compliance: "Alta",
      ownership: "Em geral usa o número do próprio restaurante",
      setup: "Intermediário",
      recommendation: "Boa ponte se você quiser manter conformidade sem assumir toda a complexidade agora",
      tone: "default" as const,
    },
    {
      provider: "Z-API",
      profile: "Mais rápida para começar, mas com risco estrutural real",
      banRisk: "Moderado a alto, dependendo do volume e do padrão de uso",
      compliance: "Baixa",
      ownership: "Também usa o número do restaurante, via sessão não-oficial",
      setup: "Mais rápido e simples",
      recommendation: "Faz sentido só como ponte consciente e temporária, aceitando possível retrabalho",
      tone: "warning" as const,
    },
  ];

  const decisionSignals = [
    {
      title: "Se a prioridade é não correr risco de bloqueio",
      description: "Continue no caminho oficial ou avalie um parceiro oficial para reduzir a fricção do onboarding.",
      icon: ShieldCheck,
      tone: "success",
    },
    {
      title: "Se a prioridade é colocar no ar imediatamente",
      description: "Z-API acelera o go-live, mas você precisa aceitar possível bloqueio, instabilidade e futura migração.",
      icon: AlertTriangle,
      tone: "warning",
    },
  ];

  return (
    <div className="container max-w-6xl space-y-6 py-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/admin/restaurant"><ArrowLeft className="h-4 w-4" /></Link>
        </Button>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <MessageSquare className="h-6 w-6 text-primary" /> WhatsApp API
          </h1>
          <p className="text-sm text-muted-foreground">Conecte o número do restaurante à API oficial para automações, templates e conversas.</p>
        </div>
      </div>

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Onboarding guiado do número do restaurante</CardTitle>
                {integrationLoading ? (
                  <Skeleton className="h-6 w-28" />
                ) : isConnected ? (
                  <Badge className="border-transparent bg-success text-success-foreground">
                    <CheckCircle2 className="mr-1 h-3 w-3" /> Conectado
                  </Badge>
                ) : (
                  <Badge variant="outline">Aguardando conexão</Badge>
                )}
              </div>
              <CardDescription>
                O fluxo recomendado é o oficial da Meta. A diferença aqui é que o painel agora guia o restaurante até a confirmação real do número.
              </CardDescription>
            </div>

            <div className="grid gap-2 text-sm sm:grid-cols-2 lg:min-w-[320px]">
              <div className="rounded-md border border-border/60 bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Status atual</p>
                <p className="font-medium text-foreground">{isConnected ? "Número pronto para uso" : STEP_LABELS[activeStep]}</p>
              </div>
              <div className="rounded-md border border-border/60 bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Próximo passo</p>
                <p className="font-medium text-foreground">{isConnected ? "Ativar automações" : STEP_LABELS[activeStep === "sync" ? "sync" : activeStep]}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Progresso da conexão</span>
              <span>{progressValue}%</span>
            </div>
            <Progress value={progressValue} className="h-2" />
            <div className="grid gap-3 lg:grid-cols-5">
              {FLOW_ORDER.map((step, index) => {
                const isDone = completedSteps.includes(step);
                const isCurrent = !isDone && step === activeStep;
                return (
                  <div
                    key={step}
                    className={cn(
                      "rounded-md border p-3 text-left transition-colors",
                      isDone && "border-success/40 bg-success/10",
                      isCurrent && "border-primary/40 bg-primary/5",
                      !isDone && !isCurrent && "border-border/60 bg-muted/20",
                    )}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-muted-foreground">Etapa {index + 1}</span>
                      {isDone ? (
                        <CircleCheckBig className="h-4 w-4 text-success" />
                      ) : isCurrent ? (
                        <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      ) : (
                        <Radio className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                    <p className="text-sm font-medium text-foreground">{STEP_LABELS[step]}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {isConnected && integration ? (
            <div className="space-y-6">
              <div className="grid gap-4 lg:grid-cols-[1.2fr,0.8fr]">
                <div className="space-y-4 rounded-md border border-success/30 bg-success/10 p-5">
                  <div className="flex items-start gap-3">
                    <CircleCheckBig className="mt-0.5 h-5 w-5 text-success" />
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">Número conectado e pronto para automações</p>
                      <p className="text-sm text-muted-foreground">
                        A plataforma já recebeu os identificadores oficiais do canal e pode usar esse número para templates, status de pedido e histórico de conversas.
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <div className="text-xs text-muted-foreground">Número conectado</div>
                      <div className="font-mono text-sm font-semibold text-foreground">{integration.display_phone_number || "—"}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Negócio</div>
                      <div className="text-sm font-semibold text-foreground">{integration.business_name || "—"}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">WABA ID</div>
                      <div className="break-all font-mono text-xs text-foreground">{integration.waba_id}</div>
                    </div>
                    <div>
                      <div className="text-xs text-muted-foreground">Phone Number ID</div>
                      <div className="break-all font-mono text-xs text-foreground">{integration.phone_number_id}</div>
                    </div>
                  </div>

                  {integration.last_error && (
                    <div className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{integration.last_error}</span>
                    </div>
                  )}
                </div>

                <div className="space-y-3 rounded-md border border-border/60 bg-muted/20 p-5">
                  <div>
                    <p className="text-sm font-medium text-foreground">Pós-conexão</p>
                    <p className="text-xs text-muted-foreground">Assim que o número conecta, a plataforma sincroniza templates e deixa o canal pronto para automações.</p>
                  </div>
                  <Button onClick={() => syncTemplates.mutate()} disabled={syncTemplates.isPending} className="w-full">
                    <RefreshCw className={cn("mr-2 h-4 w-4", syncTemplates.isPending && "animate-spin")} />
                    {syncTemplates.isPending ? "Sincronizando templates…" : "Sincronizar templates agora"}
                  </Button>
                  <Button variant="destructive" onClick={() => disconnect.mutate()} disabled={disconnect.isPending} className="w-full">
                    <Unplug className="mr-2 h-4 w-4" /> Desconectar número
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.15fr,0.85fr]">
              <div className="space-y-5">
                <div className="rounded-md border border-border/60 bg-muted/20 p-5">
                  <div className="mb-4 space-y-1">
                    <p className="text-base font-medium text-foreground">Como o restaurante conecta o próprio número</p>
                    <p className="text-sm text-muted-foreground">
                      Sem QR code e sem token manual: o dono entra no assistente oficial, escolhe o número do restaurante e confirma a ativação até a etapa final. Para números já ativos no WhatsApp Business, o caminho recomendado é a coexistência oficial.
                    </p>
                  </div>

                  <div className="grid gap-3 md:grid-cols-3">
                    {[
                      {
                        title: "1. Entrar na conta",
                        description: "Use a conta Facebook que administra o WhatsApp Business da empresa.",
                      },
                      {
                        title: "2. Escolher o número",
                         description: "Selecione um número existente ou cadastre um novo e finalize a verificação no assistente oficial. Em coexistência, conclua também a etapa final de vínculo do número.",
                      },
                      {
                        title: "3. Ativar automações",
                        description: "Depois da confirmação final, a plataforma conecta o canal e sincroniza os templates automaticamente.",
                      },
                    ].map((step) => (
                      <div key={step.title} className="rounded-md border border-border/60 bg-background p-4 text-xs">
                        <p className="font-medium text-foreground">{step.title}</p>
                        <p className="mt-1 text-muted-foreground">{step.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <WhatsAppEmbeddedSignup
                  isConnecting={exchangeCode.isPending || syncTemplates.isPending}
                  onConnected={(vars) => exchangeCode.mutate(vars)}
                  onConfigLoaded={setEmbeddedConfig}
                  onStateChange={setSignupState}
                />

                <div className="rounded-md border border-border/60 bg-background p-5">
                  <div className="mb-3 flex items-center gap-2 text-sm font-medium text-foreground">
                    <ShieldCheck className="h-4 w-4 text-primary" /> Próximo passo do restaurante
                  </div>
                  <p className="text-sm text-muted-foreground">{nextAction}</p>
                  {(signupState.hasCode && !signupState.hasPhoneNumberId) && (
                    <div className="mt-3 rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
                      A conta já foi autenticada, mas o número ainda não foi concluído. Volte para a janela ou aba da Meta, escolha o número do restaurante e siga até a confirmação final. Se esse número já estiver no WhatsApp Business, complete também a etapa de coexistência antes de fechar.
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-md border border-border/60 bg-muted/20 p-5">
                  <p className="text-sm font-medium text-foreground">Cenários suportados</p>
                  <div className="mt-3 space-y-3">
                    {scenarioCards.map((scenario) => (
                      <div key={scenario.title} className="rounded-md border border-border/60 bg-background p-4 text-xs">
                        <p className="font-medium text-foreground">{scenario.title}</p>
                        <p className="mt-1 text-muted-foreground">{scenario.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-md border border-border/60 bg-muted/20 p-5 text-sm">
                  <p className="font-medium text-foreground">Forma correta e recomendada</p>
                  <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                    <p>
                       Ferramentas como Manychat e Kommo também se apoiam no onboarding oficial da Meta. O diferencial delas é a condução visual do processo, não um tipo diferente de conexão.
                    </p>
                    <p>
                       Por isso, a forma recomendada aqui é manter a API oficial e guiar melhor a jornada: autenticar, escolher a empresa, selecionar ou cadastrar o número e só mostrar sucesso quando a Meta realmente devolver o canal pronto. Para número já em uso, o cenário correto é coexistência oficial.
                    </p>
                    <p>
                      A Meta pode abrir popup ou nova aba. Isso não muda o fluxo correto — o importante é seguir até a tela final e não interromper o assistente antes da confirmação do número.
                    </p>
                     <p>
                       O artigo que você enviou reforça exatamente isso: coexistência depende de app aprovado e do fluxo completo de Embedded Signup, então a interface agora precisa orientar melhor essa etapa de vínculo final do número.
                     </p>
                  </div>
                </div>

                <div className="rounded-md border border-border/60 bg-muted/20 p-5 text-sm">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    <p className="font-medium text-foreground">Risco e conformidade antes de migrar</p>
                  </div>

                  <div className="mt-4 space-y-3">
                    {complianceComparison.map((item) => (
                      <div key={item.provider} className="rounded-md border border-border/60 bg-background p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-foreground">{item.provider}</p>
                          <Badge
                            className={cn(
                              "border-transparent",
                              item.tone === "success" && "bg-success text-success-foreground",
                              item.tone === "warning" && "bg-warning text-foreground",
                            )}
                          >
                            {item.tone === "success" ? "Mais aderente" : "Mais arriscada"}
                          </Badge>
                        </div>

                        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
                          <div>
                            <p className="text-muted-foreground">Perfil</p>
                            <p className="font-medium text-foreground">{item.profile}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Risco de banimento/bloqueio</p>
                            <p className="font-medium text-foreground">{item.banRisk}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Conformidade com a Meta</p>
                            <p className="font-medium text-foreground">{item.compliance}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Uso do número do restaurante</p>
                            <p className="font-medium text-foreground">{item.ownership}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Dificuldade de setup</p>
                            <p className="font-medium text-foreground">{item.setup}</p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Leitura prática</p>
                            <p className="font-medium text-foreground">{item.recommendation}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 grid gap-3">
                    {decisionSignals.map((signal) => {
                      const Icon = signal.icon;
                      return (
                        <div key={signal.title} className="rounded-md border border-border/60 bg-background p-4 text-xs">
                          <div className="flex items-start gap-3">
                            <Icon className={cn("mt-0.5 h-4 w-4", signal.tone === "success" ? "text-success" : "text-warning")} />
                            <div>
                              <p className="font-medium text-foreground">{signal.title}</p>
                              <p className="mt-1 text-muted-foreground">{signal.description}</p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-4 rounded-md border border-border/60 bg-background p-4 text-xs text-muted-foreground">
                    <p>
                      <strong className="text-foreground">Resumo honesto:</strong> Z-API pode encurtar bastante o tempo de entrada, mas não elimina o risco operacional. Se a ideia é vender isso para vários restaurantes com previsibilidade, conformidade e menor chance de perder número, a rota oficial continua sendo a mais segura.
                    </p>
                  </div>
                </div>

                <div className="rounded-md border border-border/60 bg-muted/20 p-5 text-sm">
                  <p className="font-medium text-foreground">Quanto custa</p>
                  <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                    <li><strong>Grátis:</strong> 1.000 conversas iniciadas pelo cliente por mês</li>
                    <li><strong>Utility:</strong> notificações de pedido costumam ser cobradas em torno de R$ 0,05 por conversa</li>
                    <li><strong>Marketing:</strong> mensagens promocionais costumam custar em torno de R$ 0,40 por conversa</li>
                    <li>A cobrança é feita direto pela Meta na conta do próprio restaurante</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <div className="rounded-md border border-border/60 bg-muted/20 p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">Diagnóstico avançado e checklist da Meta</p>
                  <p className="text-xs text-muted-foreground">Use esta área quando precisar conferir domínio, config_id, webhook e o estado técnico da conexão.</p>
                </div>
                <CollapsibleTrigger asChild>
                  <Button variant="outline" size="sm">
                    {advancedOpen ? "Ocultar detalhes" : "Ver detalhes técnicos"}
                    <ChevronDown className={cn("ml-2 h-4 w-4 transition-transform", advancedOpen && "rotate-180")} />
                  </Button>
                </CollapsibleTrigger>
              </div>

              <CollapsibleContent className="space-y-4 pt-4">
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3 text-xs">
                  <div className="rounded-md border border-border/60 bg-background p-3">
                    <div className="text-muted-foreground">Ambiente</div>
                    <div className="font-medium text-foreground">{environmentLabel}</div>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background p-3">
                    <div className="text-muted-foreground">Origin atual</div>
                    <div className="break-all font-mono text-foreground">{embeddedConfig?.origin || currentOrigin || "—"}</div>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background p-3">
                    <div className="text-muted-foreground">App ID em runtime</div>
                    <div className="break-all font-mono text-foreground">{publicConfigLoading ? "Carregando..." : publicConfig?.app_id || "—"}</div>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background p-3">
                    <div className="text-muted-foreground">Config ID em runtime</div>
                    <div className="break-all font-mono text-foreground">{publicConfigLoading ? "Carregando..." : publicConfig?.config_id || "—"}</div>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background p-3">
                    <div className="text-muted-foreground">Graph API</div>
                    <div className="font-mono text-foreground">{publicConfigLoading ? "Carregando..." : publicConfig?.graph_version || "—"}</div>
                  </div>
                  <div className="rounded-md border border-border/60 bg-background p-3">
                    <div className="text-muted-foreground">Estado do onboarding</div>
                    <div className="font-medium text-foreground">{signupState.lastMetaEvent || signupState.status}</div>
                  </div>
                </div>

                {publicConfigError && (
                  <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                    Falha ao carregar configuração pública: {publicConfigError}
                  </div>
                )}

                {isEditorOrigin && (
                  <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-xs text-foreground">
                    O teste atual está no domínio interno do editor. Se <span className="font-mono break-all">{currentOrigin}</span> não estiver liberado na Meta, o erro de JSSDK pode reaparecer mesmo com App ID e Config ID corretos.
                  </div>
                )}

                <div className="rounded-md border border-border/60 bg-background p-4 text-xs text-muted-foreground space-y-2">
                  <p><strong>Checklist Meta:</strong> habilite Client OAuth Login, Web OAuth Login e Login with the JavaScript SDK.</p>
                  <p><strong>Allowed domains:</strong> cadastre cada origem abaixo exatamente como aparece, sem barra final:</p>
                  <ul className="list-disc space-y-1 pl-4">
                    {recommendedOrigins.map((origin) => (
                      <li key={origin}><code className="rounded bg-muted px-1 py-0.5 break-all">{origin}</code></li>
                    ))}
                  </ul>
                  <p><strong>Configuração:</strong> o <code className="rounded bg-muted px-1 py-0.5">config_id</code> precisa ser do tipo <code className="rounded bg-muted px-1 py-0.5">WhatsApp Embedded Signup</code>.</p>
                  <p><strong>Importante:</strong> o restaurante precisa concluir o assistente oficial até a confirmação do número. Se parar no meio, o login acontece mas a conexão não fecha.</p>
                </div>

                <div className="rounded-md border border-border/60 bg-background p-4 text-xs space-y-3">
                  <p className="font-medium text-foreground">Webhook (avançado)</p>
                  <div>
                    <Label className="text-xs">Callback URL</Label>
                    <div className="mt-1 flex gap-2">
                      <Input readOnly value={webhookUrl} className="font-mono text-xs" />
                      <Button size="icon" variant="outline" onClick={() => copy(webhookUrl, "URL")}>
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs">Verify Token</Label>
                    <p className="text-muted-foreground">Use o mesmo valor salvo no secret <code className="rounded bg-muted px-1 py-0.5">META_WHATSAPP_WEBHOOK_VERIFY_TOKEN</code>.</p>
                  </div>
                  <div>
                    <Label className="text-xs">Subscribe to fields</Label>
                    <p className="text-muted-foreground">Marque <code className="rounded bg-muted px-1 py-0.5">messages</code> e <code className="rounded bg-muted px-1 py-0.5">message_template_status_update</code>.</p>
                  </div>
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>
        </CardContent>
      </Card>

      {isConnected && (
        <Tabs defaultValue="templates">
          <TabsList>
            <TabsTrigger value="templates">Templates ({templates.length})</TabsTrigger>
            <TabsTrigger value="status">Automação por status</TabsTrigger>
          </TabsList>

          <TabsContent value="templates" className="space-y-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Templates aprovados</CardTitle>
                    <CardDescription>Sincronizados da sua conta Meta WhatsApp Business</CardDescription>
                  </div>
                  <Button onClick={() => syncTemplates.mutate()} disabled={syncTemplates.isPending} size="sm">
                    <RefreshCw className={cn("mr-2 h-4 w-4", syncTemplates.isPending && "animate-spin")} /> Sincronizar
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {templatesLoading ? <Skeleton className="h-32" /> : templates.length === 0 ? (
                  <div className="py-8 text-center text-sm text-muted-foreground">
                    <p>Nenhum template ainda. Clique em "Sincronizar" para puxar da Meta.</p>
                    <p className="mt-2 text-xs">Crie templates no Meta Business Manager → WhatsApp → Templates de Mensagens.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {templates.map((t: any) => (
                      <div key={t.id} className="flex items-start justify-between rounded-md border p-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-foreground">{t.name}</span>
                            <Badge variant="outline" className="text-[10px]">{t.category}</Badge>
                            <Badge
                              className={cn(
                                "border-transparent text-[10px]",
                                t.status === "approved" && "bg-success text-success-foreground",
                                t.status === "rejected" && "bg-destructive text-destructive-foreground",
                                t.status !== "approved" && t.status !== "rejected" && "bg-warning text-foreground",
                              )}
                            >
                              {t.status}
                            </Badge>
                          </div>
                          <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground">{t.body_text}</p>
                          {Array.isArray(t.variables) && t.variables.length > 0 && (
                            <p className="mt-1 text-[10px] text-muted-foreground">Variáveis: {t.variables.map((v: number) => `{{${v}}}`).join(" ")}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="status" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Notificações automáticas por status</CardTitle>
                <CardDescription>Escolha qual template é enviado quando um pedido muda de status</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {ORDER_STATUSES.map((s) => {
                  const cfg = getConfigForStatus(s.key);
                  const approved = templates.filter((t: any) => t.status === "approved");
                  return (
                    <div key={s.key} className="flex items-center gap-3 rounded-md border p-3">
                      <Switch
                        checked={cfg?.is_enabled ?? false}
                        onCheckedChange={(v) => upsertStatusConfig.mutate({
                          order_status: s.key, template_id: cfg?.template_id ?? null, is_enabled: v,
                        })}
                      />
                      <div className="w-32 text-sm font-medium text-foreground">{s.label}</div>
                      <Select
                        value={cfg?.template_id ?? "none"}
                        onValueChange={(v) => upsertStatusConfig.mutate({
                          order_status: s.key, template_id: v === "none" ? null : v, is_enabled: cfg?.is_enabled ?? true,
                        })}
                      >
                        <SelectTrigger className="flex-1"><SelectValue placeholder="Selecione um template" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— Nenhum —</SelectItem>
                          {approved.map((t: any) => (
                            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
                {templates.filter((t: any) => t.status === "approved").length === 0 && (
                  <p className="py-2 text-center text-xs text-muted-foreground">
                    Nenhum template aprovado ainda. Sincronize na aba "Templates" depois que a Meta aprovar.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
