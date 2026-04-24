import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CreditCard, Landmark, Loader2, Lock, QrCode, ShieldCheck, Wallet } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useState } from "react";
import { PaymentOnboardingWizard } from "@/components/admin/payments/PaymentOnboardingWizard";
import { ActivationPendingCard } from "@/components/admin/payments/ActivationPendingCard";
import { FeesTable, PAGARME_FEES } from "@/components/admin/payments/FeesTable";
import { formatBRL, formatPercent } from "@/lib/format";
import { PaymentSecurityFAQ } from "@/components/admin/payments/PaymentSecurityFAQ";
import { RefundPolicyFAQ } from "@/components/admin/payments/RefundPolicyFAQ";
import { SplitExplainer } from "@/components/admin/payments/SplitExplainer";
import { SettlementTimeline } from "@/components/admin/payments/SettlementTimeline";
import { PreActivationChecklist } from "@/components/admin/payments/PreActivationChecklist";
import { PaymentSupportCard } from "@/components/admin/payments/PaymentSupportCard";
import pagarmeLogo from "@/assets/pagarme-logo.png";

type Props = { restaurantId?: string };

const statusLabels: Record<string, string> = {
  not_started: "Não iniciado",
  draft: "Rascunho",
  pending_submission: "Pronto para envio",
  in_review: "Em análise",
  pending_documents: "Pendente de documentos",
  approved: "Aprovado",
  rejected: "Reprovado",
  suspended: "Suspenso",
};

export function PaymentSettingsPanel({ restaurantId }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [wizardOpen, setWizardOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["restaurant-payment-settings", restaurantId],
    enabled: !!restaurantId,
    queryFn: async () => {
      const client = supabase as any;
      const [settingsRes, recipientRes, activationRes] = await Promise.all([
        client.from("restaurant_payment_settings").select("*").eq("restaurant_id", restaurantId).maybeSingle(),
        client.from("restaurant_payment_recipients").select("*").eq("restaurant_id", restaurantId).maybeSingle(),
        client.from("payment_activation_requests").select("*").eq("restaurant_id", restaurantId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (settingsRes.error) throw settingsRes.error;
      if (recipientRes.error && recipientRes.error.code !== "PGRST116") throw recipientRes.error;
      return {
        settings: settingsRes.data,
        recipient: recipientRes.data,
        activation: activationRes?.data ?? null,
      };
    },
  });

  const settings = data?.settings;
  const recipient = data?.recipient;
  const activation = data?.activation;

  const summary = useMemo(() => {
    const pct = Number(settings?.platform_fee_percentage ?? 0);
    const fixed = Number(settings?.platform_fee_fixed_amount ?? 0);
    if ((settings?.platform_fee_mode ?? "percentage") === "fixed") return `${formatBRL(fixed)} por pedido`;
    if ((settings?.platform_fee_mode ?? "percentage") === "hybrid") return `${formatPercent(pct)} + ${formatBRL(fixed)}`;
    return `${formatPercent(pct)} por transação`;
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const client = supabase as any;
      const { error } = await client.from("restaurant_payment_settings").upsert({
        restaurant_id: restaurantId,
        ...payload,
      }, { onConflict: "restaurant_id" });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["restaurant-payment-settings", restaurantId] });
      toast({ title: "Configuração financeira salva" });
    },
    onError: (error: Error) => {
      toast({ title: "Erro ao salvar", description: error.message, variant: "destructive" });
    },
  });

  const openWizard = () => setWizardOpen(true);

  const toggleOnline = (checked: boolean) => saveMutation.mutate({
    provider: settings?.provider ?? "pagarme",
    onboarding_status: settings?.onboarding_status ?? "draft",
    payment_online_enabled: checked,
  });

  const isApproved = settings?.onboarding_status === "approved";
  const pixOn = !!settings?.pix_enabled;
  const cardOn = !!settings?.card_enabled;

  const togglePix = (checked: boolean) => {
    if (!checked && !cardOn) {
      toast({
        title: "Mantenha pelo menos um método ativo",
        description: "Ative o cartão antes de desligar o PIX, ou desative o pagamento online no switch acima.",
        variant: "destructive",
      });
      return;
    }
    saveMutation.mutate({ pix_enabled: checked });
  };

  const toggleCard = (checked: boolean) => {
    if (!checked && !pixOn) {
      toast({
        title: "Mantenha pelo menos um método ativo",
        description: "Ative o PIX antes de desligar o cartão, ou desative o pagamento online no switch acima.",
        variant: "destructive",
      });
      return;
    }
    saveMutation.mutate({ card_enabled: checked });
  };

  const handleInstallmentsChange = (value: string) => {
    const max = Math.max(1, Math.min(12, Number(value) || 1));
    saveMutation.mutate({
      card_installments_max: max,
      card_installments_enabled: max > 1,
    });
  };

  const cardFixedFees = PAGARME_FEES.processingFixed + PAGARME_FEES.antifraudFixed;

  if (!restaurantId) return null;

  return (
    <div className="space-y-6">
      <PaymentOnboardingWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        restaurantId={restaurantId}
        platformPct={Number(settings?.platform_fee_percentage ?? 1.5)}
        platformFixed={Number(settings?.platform_fee_fixed_amount ?? 0)}
      />
      {activation && activation.status !== "linked" && (
        <ActivationPendingCard
          status={activation.status}
          rejectionReason={activation.rejection_reason}
          notesAdmin={activation.notes_admin}
          createdAt={activation.created_at}
        />
      )}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2"><Wallet className="h-5 w-5" /> Receber online</CardTitle>
              <CardDescription>Onboarding white-label, split automático e fallback offline no mesmo painel.</CardDescription>
            </div>
            <Badge variant={settings?.onboarding_status === "approved" ? "default" : "secondary"}>
              {statusLabels[settings?.onboarding_status ?? "not_started"]}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Carregando configuração financeira...</div>
          ) : settings && settings.onboarding_status && settings.onboarding_status !== "not_started" ? (
            <>
              {settings.onboarding_status === "in_review" && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                  <strong>Em análise pela Pagar.me.</strong> Costuma levar até 1 dia útil. Você verá o status atualizado automaticamente aqui.
                </div>
              )}
              {settings.onboarding_status === "rejected" && (
                <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
                  <strong>Cadastro recusado.</strong> {settings.status_reason || "Revise os dados e reenvie."}
                  <div className="mt-2"><Button size="sm" onClick={openWizard}>Refazer cadastro</Button></div>
                </div>
              )}
              {settings.onboarding_status === "pending_documents" && (
                <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
                  <strong>Documentos pendentes.</strong> {settings.status_reason || "Reenvie os documentos solicitados."}
                  <div className="mt-2"><Button size="sm" onClick={openWizard}>Reenviar documentos</Button></div>
                </div>
              )}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Gateway principal</p>
                  <p className="mt-1 font-medium capitalize">{settings.provider ?? "pagarme"}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Taxa da plataforma</p>
                  <p className="mt-1 font-medium">{summary}</p>
                </div>
                <div className="rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">Conta para repasse</p>
                  <p className="mt-1 font-medium">{recipient?.bank_account_masked || "Ainda não vinculada"}</p>
                </div>
              </div>

              <div className="rounded-md border p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label className="text-sm font-medium">Ativar pagamento online</Label>
                    <p className="text-xs text-muted-foreground">Só aparece no checkout depois que a análise financeira for aprovada.</p>
                  </div>
                  <Switch
                    checked={!!settings.payment_online_enabled}
                    disabled={settings.onboarding_status !== "approved" || saveMutation.isPending}
                    onCheckedChange={toggleOnline}
                  />
                </div>
                <Separator />
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Métodos online aceitos
                  </p>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-md border p-3 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <QrCode className="h-4 w-4 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium">PIX online</p>
                            <p className="text-xs text-muted-foreground">
                              Confirmação automática • Taxa {PAGARME_FEES.pix.pct.toFixed(2)}% + R$ {PAGARME_FEES.processingFixed.toFixed(2)}
                            </p>
                          </div>
                        </div>
                        <Switch
                          checked={pixOn}
                          disabled={!isApproved || saveMutation.isPending}
                          onCheckedChange={togglePix}
                        />
                      </div>
                    </div>
                    <div className="rounded-md border p-3 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2">
                          <CreditCard className="h-4 w-4 mt-0.5" />
                          <div>
                            <p className="text-sm font-medium">Cartão online</p>
                            <p className="text-xs text-muted-foreground">
                              Crédito à vista • Taxa {PAGARME_FEES.card.avista.toFixed(2)}% + R$ {cardFixedFees.toFixed(2)}
                            </p>
                          </div>
                        </div>
                        <Switch
                          checked={cardOn}
                          disabled={!isApproved || saveMutation.isPending}
                          onCheckedChange={toggleCard}
                        />
                      </div>
                      {cardOn && (
                        <div className="flex items-center justify-between gap-3 pt-2 border-t">
                          <Label htmlFor="installments-select" className="text-xs text-muted-foreground">
                            Parcelamento até
                          </Label>
                          <Select
                            value={String(settings.card_installments_max ?? 1)}
                            onValueChange={handleInstallmentsChange}
                            disabled={!isApproved || saveMutation.isPending}
                          >
                            <SelectTrigger id="installments-select" className="h-8 w-28">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                                <SelectItem key={n} value={String(n)}>
                                  {n}x{n === 1 ? " (à vista)" : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-dashed bg-gradient-to-br from-primary/5 via-background to-background p-6 space-y-5">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="flex items-start gap-3 flex-1">
                  <div className="rounded-md bg-primary/10 p-2">
                    <ShieldCheck className="h-5 w-5 text-primary" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-semibold text-base">Receba PIX e cartão direto no checkout</p>
                    <p className="text-sm text-muted-foreground">
                      Sem maquininha, com split automático da taxa Marketize.
                      Cadastro 100% white-label — análise leva até 1 dia útil.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-start md:items-end gap-1 shrink-0">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Processado por
                  </span>
                  <img
                    src={pagarmeLogo}
                    alt="Pagar.me — Stone"
                    className="h-8 w-auto object-contain"
                    loading="lazy"
                  />
                </div>
              </div>

              <div className="rounded-md border bg-card/60 p-4 space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Por que confiar?
                </p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <span>Pagar.me é uma instituição de pagamento do <strong>Grupo Stone</strong>, regulada pelo Banco Central.</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm">
                    <Lock className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <span>Certificação <strong>PCI DSS Nível 1</strong> — o mais alto padrão de segurança para dados de cartão.</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <span>Antifraude integrado em todas as transações de cartão.</span>
                  </div>
                  <div className="flex items-start gap-2 text-sm">
                    <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                    <span>Repasse direto para a sua conta bancária via split automático.</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <Button onClick={openWizard} size="lg">
                  Ativar pagamento online
                </Button>
                <p className="text-xs text-muted-foreground">
                  Você concluirá o cadastro em poucos minutos. Nenhuma cobrança é feita sem a sua aprovação.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <SplitExplainer
        platformPct={Number(settings?.platform_fee_percentage ?? 1.5)}
        platformFixed={Number(settings?.platform_fee_fixed_amount ?? 0)}
      />

      <SettlementTimeline />

      {settings?.onboarding_status !== "approved" && <PreActivationChecklist />}

      <PaymentSupportCard />

      <FeesTable
        platformPct={Number(settings?.platform_fee_percentage ?? 1.5)}
        platformFixed={Number(settings?.platform_fee_fixed_amount ?? 0)}
        showSimulator
      />

      <PaymentSecurityFAQ />

      <RefundPolicyFAQ />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Landmark className="h-5 w-5" /> Checklist operacional</CardTitle>
          <CardDescription>Base inicial para o fluxo white-label do Pagar.me com fallback futuro para Asaas.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="rounded-md border p-3 text-sm">
            <p className="font-medium">1. Dados da empresa</p>
            <p className="mt-1 text-muted-foreground">Razão social, documento, contato e faturamento estimado.</p>
          </div>
          <div className="rounded-md border p-3 text-sm">
            <p className="font-medium">2. Documentos KYC</p>
            <p className="mt-1 text-muted-foreground">Contrato, documento do titular e comprovantes para análise.</p>
          </div>
          <div className="rounded-md border p-3 text-sm">
            <p className="font-medium">3. Conta para repasse</p>
            <p className="mt-1 text-muted-foreground">Banco, titularidade e conta mascarada exibida no painel.</p>
          </div>
          <div className="rounded-md border p-3 text-sm">
            <p className="font-medium">4. Split e ativação</p>
            <p className="mt-1 text-muted-foreground">Definição da taxa da plataforma, fallback offline e meios liberados.</p>
          </div>
        </CardContent>
      </Card>

      {settings && (
        <Card>
          <CardHeader>
            <CardTitle>Configuração rápida</CardTitle>
            <CardDescription>Ajustes iniciais até a conclusão completa do wizard financeiro.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Taxa percentual da plataforma</Label>
              <Input
                type="number"
                step="0.01"
                defaultValue={Number(settings.platform_fee_percentage ?? 1.5)}
                onBlur={(e) => saveMutation.mutate({ platform_fee_percentage: Number(e.target.value || 0) })}
              />
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}