import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";
import { FeesTable } from "./FeesTable";
import { formatBRL } from "@/lib/format";
import type { Step1Values } from "./Step1CompanyData";
import type { Step2Values } from "./Step2Documents";
import type { Step3Values } from "./Step3BankAccount";

interface Props {
  step1: Step1Values;
  step2: Step2Values;
  step3: Step3Values;
  platformPct: number;
  platformFixed: number;
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: () => void;
}

export function Step4ReviewFees({ step1, step2, step3, platformPct, platformFixed, submitting, error, onBack, onSubmit }: Props) {
  const [accepted, setAccepted] = useState(false);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumo do cadastro</CardTitle>
          <CardDescription>Revise os dados antes de enviar para análise.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="grid gap-2 md:grid-cols-2">
            <Field label="Tipo">{step1.legal_type === "pf" ? "Pessoa Física" : "Pessoa Jurídica"}</Field>
            <Field label="Documento">{step1.document}</Field>
            <Field label={step1.legal_type === "pf" ? "Nome" : "Razão social"}>{step1.legal_name}</Field>
            {step1.trading_name && <Field label="Nome fantasia">{step1.trading_name}</Field>}
            <Field label="E-mail">{step1.email}</Field>
            <Field label="Telefone">{step1.phone}</Field>
            <Field label="Faturamento estimado">{formatBRL(step1.monthly_revenue)}</Field>
            <Field label="Endereço">{`${step1.street}, ${step1.number}${step1.complement ? ` - ${step1.complement}` : ""} • ${step1.neighborhood} • ${step1.city}/${step1.state} • ${step1.cep}`}</Field>
          </div>
          <div className="border-t pt-3 grid gap-2 md:grid-cols-2">
            <Field label="Banco">{step3.bank_code}</Field>
            <Field label="Agência / Conta">{`${step3.agency}${step3.agency_dv ? `-${step3.agency_dv}` : ""} / ${step3.account}-${step3.account_dv}`}</Field>
            <Field label="Tipo de conta">{step3.type === "checking" ? "Corrente" : "Poupança"}</Field>
            <Field label="Titular">{step3.holder_name}</Field>
          </div>
          <div className="border-t pt-3 grid gap-2 md:grid-cols-2">
            <Field label="Documentos enviados">
              {[
                step2.identity_doc_url && "Documento (frente)",
                step2.identity_doc_back_url && "Documento (verso)",
                step2.address_proof_url && "Comprovante de endereço",
                step2.selfie_url && "Selfie",
                step2.social_contract_url && "Contrato social",
              ].filter(Boolean).join(" • ") || "Nenhum"}
            </Field>
          </div>
        </CardContent>
      </Card>

      <FeesTable platformPct={platformPct} platformFixed={platformFixed} showExample showSimulator />

      <label className="flex items-start gap-3 rounded-md border p-3 cursor-pointer">
        <Checkbox checked={accepted} onCheckedChange={(c) => setAccepted(Boolean(c))} className="mt-0.5" />
        <span className="text-sm text-muted-foreground">
          Li e concordo com as taxas exibidas, com os termos do Pagar.me e autorizo o split automático
          das tarifas da plataforma Marketize a cada cobrança liquidada.
        </span>
      </label>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack} disabled={submitting}>Voltar</Button>
        <Button type="button" onClick={onSubmit} disabled={!accepted || submitting}>
          {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Enviar para análise
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border p-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 font-medium break-words">{children}</p>
    </div>
  );
}