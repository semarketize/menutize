import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Step1CompanyData, type Step1Values } from "./Step1CompanyData";
import { Step2Documents, type Step2Values } from "./Step2Documents";
import { Step3BankAccount, type Step3Values } from "./Step3BankAccount";
import { Step4ReviewFees } from "./Step4ReviewFees";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, FileCheck2, Landmark, Receipt } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restaurantId: string;
  platformPct: number;
  platformFixed: number;
}

const STEPS = [
  { id: 1, label: "Dados", icon: Building2 },
  { id: 2, label: "Documentos", icon: FileCheck2 },
  { id: 3, label: "Conta", icon: Landmark },
  { id: 4, label: "Revisão", icon: Receipt },
];

export function PaymentOnboardingWizard({ open, onOpenChange, restaurantId, platformPct, platformFixed }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState(1);
  const [step1, setStep1] = useState<Step1Values | null>(null);
  const [step2, setStep2] = useState<Step2Values | null>(null);
  const [step3, setStep3] = useState<Step3Values | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    onOpenChange(false);
    setTimeout(() => {
      setStep(1); setStep1(null); setStep2(null); setStep3(null); setSubmitting(false); setError(null);
    }, 200);
  };

  const submit = async () => {
    if (!step1 || !step2 || !step3) return;
    setSubmitting(true);
    setError(null);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke("pagarme-create-recipient", {
        body: {
          restaurant_id: restaurantId,
          company: step1,
          documents: step2,
          bank: step3,
          accepted_fees: { platform_pct: platformPct, platform_fixed: platformFixed },
        },
      });
      if (invokeError) throw new Error(invokeError.message || "Falha ao enviar cadastro.");
      if (data?.error) throw new Error(data.error);
      toast({ title: "Cadastro enviado!", description: "Sua conta entrou em análise. Você verá o status atualizado por aqui." });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-settings", restaurantId] });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-public", restaurantId] });
      close();
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Não foi possível enviar o cadastro.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ativar pagamento online</DialogTitle>
          <DialogDescription>
            Cadastre sua empresa para receber PIX e cartão direto no checkout. Análise da Pagar.me leva até 1 dia útil.
          </DialogDescription>
        </DialogHeader>

        <ol className="flex items-center justify-between gap-2 border-b pb-4 mb-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <li key={s.id} className="flex-1 flex flex-col items-center gap-1">
                <div className={`h-8 w-8 rounded-full flex items-center justify-center border ${
                  active ? "bg-primary text-primary-foreground border-primary"
                    : done ? "bg-primary/20 border-primary/40 text-primary"
                    : "bg-muted border-border text-muted-foreground"
                }`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className={`text-[11px] ${active ? "font-medium" : "text-muted-foreground"}`}>{s.label}</span>
              </li>
            );
          })}
        </ol>

        {step === 1 && (
          <Step1CompanyData
            defaultValues={step1 ?? undefined}
            onCancel={close}
            onNext={(values) => { setStep1(values); setStep(2); }}
          />
        )}
        {step === 2 && step1 && (
          <Step2Documents
            legalType={step1.legal_type}
            restaurantId={restaurantId}
            defaultValues={step2 ?? undefined}
            onBack={() => setStep(1)}
            onNext={(values) => { setStep2(values); setStep(3); }}
          />
        )}
        {step === 3 && step1 && (
          <Step3BankAccount
            ownerLegalType={step1.legal_type}
            ownerDocument={step1.document}
            defaultValues={step3 ?? undefined}
            onBack={() => setStep(2)}
            onNext={(values) => { setStep3(values); setStep(4); }}
          />
        )}
        {step === 4 && step1 && step2 && step3 && (
          <Step4ReviewFees
            step1={step1}
            step2={step2}
            step3={step3}
            platformPct={platformPct}
            platformFixed={platformFixed}
            submitting={submitting}
            error={error}
            onBack={() => setStep(3)}
            onSubmit={submit}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}