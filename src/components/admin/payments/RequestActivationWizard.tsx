import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Step2Documents, type Step2Values } from "./Step2Documents";
import { Step3BankAccount, type Step3Values } from "./Step3BankAccount";
import { isValidCPF, maskCEP, maskCNPJ, maskCPF, maskPhone } from "@/lib/masks";
import { Building2, FileCheck2, Landmark, Receipt, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

function isValidCNPJ(value: string) {
  const cnpj = value.replace(/\D/g, "");
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (slice: number) => {
    let sum = 0; let pos = slice - 7;
    for (let i = slice; i >= 1; i--) { sum += Number(cnpj[slice - i]) * pos--; if (pos < 2) pos = 9; }
    const r = sum % 11; return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

const COMPANY_TYPES = ["MEI", "EI", "LTDA", "EIRELI", "SA", "Outro"] as const;

const step1Schema = z.object({
  legal_type: z.enum(["pf", "pj"]),
  document: z.string().min(1, "Documento obrigatório"),
  legal_name: z.string().min(2, "Informe o nome ou razão social").max(255),
  trading_name: z.string().max(255).optional(),
  company_type: z.string().optional(),
  founding_date: z.string().optional(),
  email: z.string().email("E-mail inválido").max(255),
  phone: z.string().min(10, "Telefone inválido"),
  monthly_revenue: z.coerce.number().min(0, "Faturamento inválido"),
  annual_revenue: z.coerce.number().min(0).optional(),
  cep: z.string().min(8, "CEP inválido"),
  street: z.string().min(2, "Rua obrigatória"),
  number: z.string().min(1, "Número obrigatório"),
  complement: z.string().optional(),
  reference_point: z.string().optional(),
  neighborhood: z.string().min(1, "Bairro obrigatório"),
  city: z.string().min(2, "Cidade obrigatória"),
  state: z.string().length(2, "UF inválida"),
}).refine((d) => d.legal_type === "pf" ? isValidCPF(d.document) : isValidCNPJ(d.document), {
  message: "Documento inválido para o tipo selecionado",
  path: ["document"],
}).refine((d) => d.legal_type === "pf" ? true : !!d.company_type && !!d.founding_date && !!d.trading_name, {
  message: "Para PJ informe nome fantasia, tipo societário e data de fundação",
  path: ["company_type"],
});

type Step1Values = z.infer<typeof step1Schema>;

const partnerSchema = z.object({
  partner_full_name: z.string().min(2, "Nome do sócio responsável"),
  partner_cpf: z.string().refine(isValidCPF, "CPF inválido"),
  partner_birth_date: z.string().min(10, "Data de nascimento obrigatória"),
  partner_mother_name: z.string().min(2, "Nome da mãe obrigatório"),
  partner_email: z.string().email("E-mail inválido"),
  partner_phone: z.string().min(10, "Telefone inválido"),
  partner_occupation: z.string().min(2, "Ocupação obrigatória"),
  partner_cep: z.string().min(8, "CEP inválido"),
  partner_street: z.string().min(2, "Rua obrigatória"),
  partner_number: z.string().min(1, "Número obrigatório"),
  partner_complement: z.string().optional(),
  partner_neighborhood: z.string().min(1, "Bairro obrigatório"),
  partner_city: z.string().min(2, "Cidade obrigatória"),
  partner_state: z.string().length(2, "UF inválida"),
});

type PartnerValues = z.infer<typeof partnerSchema>;

interface Props {
  restaurantId: string;
  onBack: () => void;
  onSent: () => void;
}

const STEPS = [
  { id: 1, label: "Empresa", icon: Building2 },
  { id: 2, label: "Sócio", icon: FileCheck2 },
  { id: 3, label: "Banco", icon: Landmark },
  { id: 4, label: "Documentos", icon: Receipt },
];

export function RequestActivationWizard({ restaurantId, onBack, onSent }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [step, setStep] = useState(1);
  const [step1, setStep1] = useState<Step1Values | null>(null);
  const [partner, setPartner] = useState<PartnerValues | null>(null);
  const [bank, setBank] = useState<Step3Values | null>(null);
  const [docs, setDocs] = useState<Step2Values | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (finalDocs: Step2Values) => {
    if (!step1 || !partner || !bank) return;
    setSubmitting(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth?.user?.id;
      if (!userId) throw new Error("Sessão expirada. Faça login novamente.");

      const payload = { company: step1, partner, bank };
      const documents = finalDocs;

      const { error: insertErr } = await (supabase as any)
        .from("payment_activation_requests")
        .insert({
          restaurant_id: restaurantId,
          requested_by: userId,
          status: "pending",
          payload,
          documents,
        });
      if (insertErr) throw insertErr;

      // Update onboarding status to awaiting_manual_review
      await (supabase as any)
        .from("restaurant_payment_settings")
        .upsert({
          restaurant_id: restaurantId,
          provider: "pagarme",
          onboarding_status: "awaiting_manual_review",
          last_submitted_at: new Date().toISOString(),
        }, { onConflict: "restaurant_id" });

      toast({ title: "Solicitação enviada!", description: "Equipe Marketize vai validar em até 1 dia útil." });
      qc.invalidateQueries({ queryKey: ["restaurant-payment-settings", restaurantId] });
      qc.invalidateQueries({ queryKey: ["payment-activation-requests"] });
      onSent();
    } catch (e: any) {
      toast({ title: "Erro ao enviar", description: e?.message ?? "Tente novamente.", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertDescription>
          Preencha exatamente como aparece nos documentos. Nossa equipe valida e ativa em até 1 dia útil.
        </AlertDescription>
      </Alert>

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
        <CompanyForm
          defaultValues={step1 ?? undefined}
          onCancel={onBack}
          onNext={(v) => { setStep1(v); setStep(2); }}
        />
      )}
      {step === 2 && step1 && (
        <PartnerForm
          legalType={step1.legal_type}
          defaultValues={partner ?? undefined}
          onBack={() => setStep(1)}
          onNext={(v) => { setPartner(v); setStep(3); }}
        />
      )}
      {step === 3 && step1 && (
        <Step3BankAccount
          ownerLegalType={step1.legal_type}
          ownerDocument={step1.document}
          defaultValues={bank ?? undefined}
          onBack={() => setStep(2)}
          onNext={(v) => { setBank(v); setStep(4); }}
        />
      )}
      {step === 4 && (
        <div className="space-y-4">
          <Step2Documents
            legalType={step1?.legal_type ?? "pj"}
            restaurantId={restaurantId}
            defaultValues={docs ?? undefined}
            onBack={() => setStep(3)}
            onNext={(v) => { setDocs(v); submit(v); }}
          />
          {submitting && <p className="text-sm text-muted-foreground">Enviando solicitação...</p>}
        </div>
      )}
    </div>
  );
}

function CompanyForm({ defaultValues, onCancel, onNext }: { defaultValues?: Partial<Step1Values>; onCancel: () => void; onNext: (v: Step1Values) => void }) {
  const form = useForm<Step1Values>({
    resolver: zodResolver(step1Schema),
    defaultValues: {
      legal_type: "pj", document: "", legal_name: "", trading_name: "",
      company_type: "LTDA", founding_date: "",
      email: "", phone: "", monthly_revenue: 0, annual_revenue: 0,
      cep: "", street: "", number: "", complement: "", reference_point: "",
      neighborhood: "", city: "", state: "",
      ...defaultValues,
    },
  });
  const legalType = form.watch("legal_type");

  const lookupCep = async (raw: string) => {
    const cep = raw.replace(/\D/g, "");
    if (cep.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (data?.erro) return;
      form.setValue("street", data.logradouro || "");
      form.setValue("neighborhood", data.bairro || "");
      form.setValue("city", data.localidade || "");
      form.setValue("state", (data.uf || "").toUpperCase());
    } catch { /* silent */ }
  };

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onNext)}>
        <div className="space-y-2">
          <Label>Tipo de cadastro</Label>
          <RadioGroup value={legalType} onValueChange={(v) => form.setValue("legal_type", v as "pf" | "pj")} className="flex gap-4">
            <div className="flex items-center gap-2"><RadioGroupItem value="pf" id="rt-pf" /><Label htmlFor="rt-pf">Pessoa Física</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem value="pj" id="rt-pj" /><Label htmlFor="rt-pj">Pessoa Jurídica</Label></div>
          </RadioGroup>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField control={form.control} name="document" render={({ field }) => (
            <FormItem>
              <FormLabel>{legalType === "pf" ? "CPF" : "CNPJ"}</FormLabel>
              <FormControl><Input {...field} value={legalType === "pf" ? maskCPF(field.value || "") : maskCNPJ(field.value || "")} onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="legal_name" render={({ field }) => (
            <FormItem>
              <FormLabel>{legalType === "pf" ? "Nome completo" : "Razão social"}</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          {legalType === "pj" && (
            <>
              <FormField control={form.control} name="trading_name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome fantasia</FormLabel>
                  <FormControl><Input {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="company_type" render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo societário</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger></FormControl>
                    <SelectContent>
                      {COMPANY_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="founding_date" render={({ field }) => (
                <FormItem>
                  <FormLabel>Data de fundação</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="annual_revenue" render={({ field }) => (
                <FormItem>
                  <FormLabel>Faturamento anual (R$)</FormLabel>
                  <FormControl><Input type="number" min="0" step="100" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </>
          )}
          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail da empresa</FormLabel>
              <FormControl><Input type="email" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="phone" render={({ field }) => (
            <FormItem>
              <FormLabel>Telefone da empresa</FormLabel>
              <FormControl><Input {...field} value={maskPhone(field.value || "")} onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="monthly_revenue" render={({ field }) => (
            <FormItem>
              <FormLabel>Faturamento mensal estimado (R$)</FormLabel>
              <FormControl><Input type="number" min="0" step="100" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="border-t pt-4">
          <p className="text-sm font-medium mb-2">Endereço da empresa</p>
          <div className="grid gap-4 md:grid-cols-3">
            <FormField control={form.control} name="cep" render={({ field }) => (
              <FormItem>
                <FormLabel>CEP</FormLabel>
                <FormControl><Input {...field} value={maskCEP(field.value || "")} onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); field.onChange(d); if (d.length === 8) lookupCep(d); }} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="street" render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Rua</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="number" render={({ field }) => (
              <FormItem><FormLabel>Número</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="complement" render={({ field }) => (
              <FormItem><FormLabel>Complemento</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="reference_point" render={({ field }) => (
              <FormItem><FormLabel>Ponto de referência (opcional)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="neighborhood" render={({ field }) => (
              <FormItem><FormLabel>Bairro</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="city" render={({ field }) => (
              <FormItem className="md:col-span-2"><FormLabel>Cidade</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="state" render={({ field }) => (
              <FormItem><FormLabel>UF</FormLabel><FormControl><Input {...field} maxLength={2} onChange={(e) => field.onChange(e.target.value.toUpperCase().slice(0, 2))} /></FormControl><FormMessage /></FormItem>
            )} />
          </div>
        </div>

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Voltar</Button>
          <Button type="submit">Avançar</Button>
        </div>
      </form>
    </Form>
  );
}

function PartnerForm({ legalType, defaultValues, onBack, onNext }: { legalType: "pf" | "pj"; defaultValues?: Partial<PartnerValues>; onBack: () => void; onNext: (v: PartnerValues) => void }) {
  const form = useForm<PartnerValues>({
    resolver: zodResolver(partnerSchema),
    defaultValues: {
      partner_full_name: "", partner_cpf: "", partner_birth_date: "", partner_mother_name: "",
      partner_email: "", partner_phone: "", partner_occupation: "",
      partner_cep: "", partner_street: "", partner_number: "", partner_complement: "",
      partner_neighborhood: "", partner_city: "", partner_state: "",
      ...defaultValues,
    },
  });

  const lookupCep = async (raw: string) => {
    const cep = raw.replace(/\D/g, "");
    if (cep.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (data?.erro) return;
      form.setValue("partner_street", data.logradouro || "");
      form.setValue("partner_neighborhood", data.bairro || "");
      form.setValue("partner_city", data.localidade || "");
      form.setValue("partner_state", (data.uf || "").toUpperCase());
    } catch { /* silent */ }
  };

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onNext)}>
        <p className="text-sm text-muted-foreground">
          {legalType === "pj" ? "Dados do sócio responsável (administrador) — Pagar.me exige esses dados separados da empresa." : "Confirme seus dados pessoais."}
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          <FormField control={form.control} name="partner_full_name" render={({ field }) => (
            <FormItem><FormLabel>Nome completo</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="partner_cpf" render={({ field }) => (
            <FormItem>
              <FormLabel>CPF</FormLabel>
              <FormControl><Input {...field} value={maskCPF(field.value || "")} onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="partner_birth_date" render={({ field }) => (
            <FormItem><FormLabel>Data de nascimento</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="partner_mother_name" render={({ field }) => (
            <FormItem><FormLabel>Nome da mãe</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="partner_email" render={({ field }) => (
            <FormItem><FormLabel>E-mail pessoal</FormLabel><FormControl><Input type="email" {...field} /></FormControl><FormMessage /></FormItem>
          )} />
          <FormField control={form.control} name="partner_phone" render={({ field }) => (
            <FormItem>
              <FormLabel>Telefone pessoal</FormLabel>
              <FormControl><Input {...field} value={maskPhone(field.value || "")} onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="partner_occupation" render={({ field }) => (
            <FormItem className="md:col-span-2"><FormLabel>Ocupação profissional</FormLabel><FormControl><Input {...field} placeholder="Ex.: Empresário, Comerciante" /></FormControl><FormMessage /></FormItem>
          )} />
        </div>

        <div className="border-t pt-4">
          <p className="text-sm font-medium mb-2">Endereço residencial do sócio</p>
          <div className="grid gap-4 md:grid-cols-3">
            <FormField control={form.control} name="partner_cep" render={({ field }) => (
              <FormItem>
                <FormLabel>CEP</FormLabel>
                <FormControl><Input {...field} value={maskCEP(field.value || "")} onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); field.onChange(d); if (d.length === 8) lookupCep(d); }} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="partner_street" render={({ field }) => (
              <FormItem className="md:col-span-2"><FormLabel>Rua</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="partner_number" render={({ field }) => (
              <FormItem><FormLabel>Número</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="partner_complement" render={({ field }) => (
              <FormItem><FormLabel>Complemento</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="partner_neighborhood" render={({ field }) => (
              <FormItem><FormLabel>Bairro</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="partner_city" render={({ field }) => (
              <FormItem className="md:col-span-2"><FormLabel>Cidade</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="partner_state" render={({ field }) => (
              <FormItem><FormLabel>UF</FormLabel><FormControl><Input {...field} maxLength={2} onChange={(e) => field.onChange(e.target.value.toUpperCase().slice(0, 2))} /></FormControl><FormMessage /></FormItem>
            )} />
          </div>
        </div>

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
          <Button type="submit">Avançar</Button>
        </div>
      </form>
    </Form>
  );
}