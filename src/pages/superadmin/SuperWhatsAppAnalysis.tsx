import { useMemo, useState } from "react";
import { AlertTriangle, BadgeDollarSign, ShieldCheck, Scale, Zap } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AUTOMACOES_WHATSAPP_API_DOC } from "@/docs/automacoes-whatsapp-api";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/contexts/AuthContext";

const pricingAssumptions = {
  officialUtility: 0.05,
  officialMarketing: 0.4,
  twilioUtility: 0.09,
  twilioMarketing: 0.46,
  zapiPlan: 99.99,
};

export default function SuperWhatsAppAnalysis() {
  const { isSuperAdmin, loading } = useAuth();
  const [monthlyUtilityConversations, setMonthlyUtilityConversations] = useState("900");
  const [monthlyMarketingConversations, setMonthlyMarketingConversations] = useState("500");

  const utilityConversations = Number(monthlyUtilityConversations) || 0;
  const marketingConversations = Number(monthlyMarketingConversations) || 0;

  const comparisonRows = useMemo(() => [
    {
      provider: "API oficial",
      badge: "Mais segura",
      tone: "success",
      risk: "Baixo risco estrutural; permanece sujeito a bloqueios de qualidade se houver reclamação, opt-in ruim ou conteúdo inadequado.",
      compliance: "Alta conformidade, dentro da política oficial.",
      ownership: "Usa o número do próprio restaurante com vínculo oficial.",
      setup: "Mais burocrático no início.",
      monthlyEstimate: utilityConversations * pricingAssumptions.officialUtility + marketingConversations * pricingAssumptions.officialMarketing,
      pricing: "Cobrança por conversa. Boa previsibilidade para operação recorrente.",
    },
    {
      provider: "Twilio",
      badge: "Oficial com intermediação",
      tone: "default",
      risk: "Risco próximo ao oficial porque continua em trilha aprovada; o principal trade-off é custo maior e dependência do provedor.",
      compliance: "Alta conformidade, com onboarding mediado.",
      ownership: "Em geral mantém o número do restaurante, sujeito ao onboarding do provedor.",
      setup: "Complexidade intermediária.",
      monthlyEstimate: utilityConversations * pricingAssumptions.twilioUtility + marketingConversations * pricingAssumptions.twilioMarketing,
      pricing: "Normalmente soma fee do provedor + custo oficial do canal.",
    },
    {
      provider: "Z-API",
      badge: "Maior risco",
      tone: "warning",
      risk: "Pode funcionar bem no curto prazo, mas há risco real de desconexão, bloqueio temporário e até perda do número, especialmente com volume alto ou automação agressiva.",
      compliance: "Baixa conformidade, fora da trilha oficial.",
      ownership: "Também usa o número do restaurante, mas por sessão não oficial.",
      setup: "Mais rápida para colocar no ar.",
      monthlyEstimate: pricingAssumptions.zapiPlan,
      pricing: "Custo fixo parece simples, mas não inclui custo operacional de instabilidade e eventual migração.",
    },
  ], [utilityConversations, marketingConversations]);

  const summaryCards = [
    {
      title: "Se a prioridade é estabilidade",
      description: "API oficial continua sendo a rota com menor chance de perder o canal do cliente.",
      icon: ShieldCheck,
      tone: "success",
    },
    {
      title: "Se a prioridade é velocidade sem sair do oficial",
      description: "Twilio entra como ponte prática, mas com custo maior por operação.",
      icon: BadgeDollarSign,
      tone: "default",
    },
    {
      title: "Se a prioridade é imediatismo",
      description: "Z-API acelera o go-live, porém o risco não é teórico e deve ser assumido conscientemente.",
      icon: AlertTriangle,
      tone: "warning",
    },
  ];

  if (!loading && !isSuperAdmin) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <CardHeader>
            <CardTitle>Acesso restrito</CardTitle>
            <CardDescription>
              Somente superadministradores podem visualizar a análise estratégica do WhatsApp.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Estratégia WhatsApp</h1>
        <p className="mt-1 text-muted-foreground">
          Análise interna de risco, conformidade e custo para decidir entre API oficial, Twilio e Z-API.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr,0.8fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Scale className="h-5 w-5 text-primary" />
                <CardTitle>Comparativo real</CardTitle>
              </div>
              <CardDescription>
                Sem alarmismo: foco em risco estrutural, aderência à política e esforço de implantação.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <Label className="text-xs">Conversas utility/mês</Label>
                  <Input
                    value={monthlyUtilityConversations}
                    onChange={(e) => setMonthlyUtilityConversations(e.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label className="text-xs">Conversas marketing/mês</Label>
                  <Input
                    value={monthlyMarketingConversations}
                    onChange={(e) => setMonthlyMarketingConversations(e.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    className="mt-1"
                  />
                </div>
              </div>

              {comparisonRows.map((item) => (
                <div key={item.provider} className="rounded-md border border-border/60 bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground">{item.provider}</p>
                    <Badge
                      className={
                        item.tone === "success"
                          ? "border-transparent bg-success text-success-foreground"
                          : item.tone === "warning"
                            ? "border-transparent bg-warning text-foreground"
                            : "border-transparent bg-secondary text-secondary-foreground"
                      }
                    >
                      {item.badge}
                    </Badge>
                  </div>

                  <div className="mt-3 grid gap-3 text-xs md:grid-cols-2">
                    <div>
                      <p className="text-muted-foreground">Risco real</p>
                      <p className="font-medium text-foreground">{item.risk}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Conformidade</p>
                      <p className="font-medium text-foreground">{item.compliance}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Uso do número do restaurante</p>
                      <p className="font-medium text-foreground">{item.ownership}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Setup</p>
                      <p className="font-medium text-foreground">{item.setup}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Estimativa mensal</p>
                      <p className="font-medium text-foreground">~ R$ {item.monthlyEstimate.toFixed(2).replace(".", ",")}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Leitura de preço</p>
                      <p className="font-medium text-foreground">{item.pricing}</p>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-primary" />
                <CardTitle>Sinais de decisão</CardTitle>
              </div>
              <CardDescription>Leitura rápida para escolher o próximo passo da plataforma.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {summaryCards.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="rounded-md border border-border/60 bg-card p-4 text-sm">
                    <div className="flex items-start gap-3">
                      <Icon className={item.tone === "success" ? "mt-0.5 h-4 w-4 text-success" : item.tone === "warning" ? "mt-0.5 h-4 w-4 text-warning" : "mt-0.5 h-4 w-4 text-primary"} />
                      <div>
                        <p className="font-medium text-foreground">{item.title}</p>
                        <p className="mt-1 text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Referência estratégica</CardTitle>
            <CardDescription>Resumo do roadmap técnico já documentado para a trilha oficial.</CardDescription>
          </CardHeader>
          <Separator />
          <CardContent className="space-y-3 pt-6 text-sm text-muted-foreground">
            {AUTOMACOES_WHATSAPP_API_DOC.split("\n").slice(0, 24).map((line, index) => (
              line.trim() ? <p key={index}>{line.replace(/^#+\s*/, "")}</p> : <div key={index} className="h-1" />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}