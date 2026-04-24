import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Step2Documents, type Step2Values } from "./Step2Documents";
import { Step3BankAccount, type Step3Values } from "./Step3BankAccount";
import { PartnerListEditor, type PartnerEntry, EMPTY_PARTNER } from "./PartnerListEditor";
import { AntecipationTransferStep, type SettlementValues, DEFAULT_SETTLEMENT } from "./AntecipationTransferStep";
import { PhoneFieldGroup, EMPTY_PHONE, isValidPhone, type PhoneValue } from "./PhoneFieldGroup";
import { isValidCPF, maskCEP, maskCNPJ, maskCPF } from "@/lib/masks";
import { Building2, FileCheck2, Landmark, MapPin, Receipt, ShieldCheck, UserCircle2, Wallet } from "lucide-react";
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

const phoneSchema = z.object({
  type: z.enum(["mobile", "landline"]),
  area_code: z.string().regex(/^\d{2}$/, "DDD inválido"),
  number: z.string().refine((v) => v.replace(/\D/g, "").length >= 8, "Número inválido"),
});

const cadastroSchema = z.object({
  legal_type: z.enum(["pf", "pj"]),
  document: z.string().min(1, "Documento obrigatório"),
  legal_name: z.string().min(2, "Informe nome ou razão social").max(255),
  trading_name: z.string().max(255).optional(),
  description: z.string().max(255).optional(),
  website: z.string().max(255).optional(),
  email: z.string().email("E-mail inválido"),
  phone: phoneSchema,
  monthly_revenue: z.coerce.number().min(0),
  annual_revenue: z.coerce.number().min(0).optional(),
  // PJ
  company_type: z.string().optional(),
  founding_date: z.string().optional(),
  // PF (campos do form oficial)
  birth_date: z.string().optional(),
  mother_name: z.string().optional(),
  occupation: z.string().optional(),
}).refine((d) => d.legal_type === "pf" ? isValidCPF(d.document) : isValidCNPJ(d.document), {
  message: "Documento inválido para o tipo selecionado", path: ["document"],
}).refine((d) => d.legal_type === "pj" ? !!d.company_type && !!d.founding_date && !!d.trading_name : true, {
  message: "Informe nome fantasia, tipo societário e data de fundação", path: ["company_type"],
}).refine((d) => d.legal_type === "pf"
  ? !!d.birth_date && !!d.mother_name && !!d.occupation
  : true, {
  message: "Informe nascimento, nome da mãe e ocupação", path: ["birth_date"],
});

type CadastroValues = z.infer<typeof cadastroSchema>;

const addressSchema = z.object({
  cep: z.string().refine((v) => v.replace(/\D/g, "").length === 8, "CEP inválido"),
  street: z.string().min(2, "Rua obrigatória"),
  number: z.string().min(1, "Número ou marque S/N"),
  no_number: z.boolean().optional(),
  complement: z.string().optional(),
  reference_point: z.string().optional(),
  neighborhood: z.string().min(1, "Bairro obrigatório"),
  city: z.string().min(2, "Cidade obrigatória"),
  state: z.string().length(2, "UF inválida"),
});
type AddressValues = z.infer<typeof addressSchema>;

interface Props {
  restaurantId: string;
  onBack: () => void;
  onSent: () => void;
}

const STEP_ICONS = { cadastro: Building2, address: MapPin, partners: UserCircle2, bank: Landmark, settlement: Wallet, docs: Receipt };

export function RequestActivationWizard({ restaurantId, onBack, onSent }: Props) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [legalType, setLegalType] = useState<"pf" | "pj">("pj");
  const [step, setStep] = useState(1);
  const [cadastro, setCadastro] = useState<CadastroValues | null>(null);
  const [address, setAddress] = useState<AddressValues | null>(null);
  const [partners, setPartners] = useState<PartnerEntry[] | null>(null);
  const [bank, setBank] = useState<Step3Values | null>(null);
  const [settlement, setSettlement] = useState<SettlementValues | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const stepsList = useMemo(() => {
    if (legalType === "pj") {
      return [
        { id: 1, label: "Empresa", icon: STEP_ICONS.cadastro },
        { id: 2, label: "Endereço", icon: STEP_ICONS.address },
        { id: 3, label: "Sócios", icon: STEP_ICONS.partners },
        { id: 4, label: "Banco", icon: STEP_ICONS.bank },
        { id: 5, label: "Recebimentos", icon: STEP_ICONS.settlement },
        { id: 6, label: "Documentos", icon: STEP_ICONS.docs },
      ];
    }
    return [
      { id: 1, label: "Pessoa", icon: STEP_ICONS.cadastro },
      { id: 2, label: "Endereço", icon: STEP_ICONS.address },
      { id: 3, label: "Banco", icon: STEP_ICONS.bank },
      { id: 4, label: "Recebimentos", icon: STEP_ICONS.settlement },
      { id: 5, label: "Documentos", icon: STEP_ICONS.docs },
    ];
  }, [legalType]);

  const submit = async (finalDocs: Step2Values) => {
    if (!cadastro || !address || !bank || !settlement) return;
    if (legalType === "pj" && (!partners || partners.length === 0)) return;

    setSubmitting(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth?.user?.id;
      if (!userId) throw new Error("Sessão expirada. Faça login novamente.");

      const payload = {
        version: 2,
        company: { ...cadastro, ...address },
        partners: legalType === "pj" ? partners : null,
        bank,
        settlement,
      };

      const { error: insertErr } = await (supabase as any)
        .from("payment_activation_requests")
        .insert({
          restaurant_id: restaurantId,
          requested_by: userId,
          status: "pending",
          payload,
          documents: finalDocs,
        });
      if (insertErr) throw insertErr;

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

  // Mapeamento step → componente (depende de legalType)
  const renderStep = () => {
    if (legalType === "pj") {
      switch (step) {
        case 1:
          return <CadastroForm
            legalType={legalType}
            onLegalTypeChange={(t) => { setLegalType(t); setStep(1); }}
            defaultValues={cadastro ?? undefined}
            onCancel={onBack}
            onNext={(v) => { setCadastro(v); setStep(2); }}
          />;
        case 2:
          return <AddressForm
            title="Endereço da empresa"
            defaultValues={address ?? undefined}
            onBack={() => setStep(1)}
            onNext={(v) => { setAddress(v); setStep(3); }}
          />;
        case 3:
          return <PartnerListEditor
            defaultValues={partners ?? [{ ...EMPTY_PARTNER, is_primary: true }]}
            onBack={() => setStep(2)}
            onNext={(v) => { setPartners(v); setStep(4); }}
          />;
        case 4:
          return <Step3BankAccount
            ownerLegalType={legalType}
            ownerDocument={cadastro?.document ?? ""}
            defaultValues={bank ?? undefined}
            onBack={() => setStep(3)}
            onNext={(v) => { setBank(v); setStep(5); }}
          />;
        case 5:
          return <AntecipationTransferStep
            defaultValues={settlement ?? DEFAULT_SETTLEMENT}
            onBack={() => setStep(4)}
            onNext={(v) => { setSettlement(v); setStep(6); }}
          />;
        case 6:
          return <div className="space-y-4">
            <Step2Documents
              legalType={legalType}
              restaurantId={restaurantId}
              onBack={() => setStep(5)}
              onNext={submit}
            />
            {submitting && <p className="text-sm text-muted-foreground">Enviando solicitação...</p>}
          </div>;
      }
    } else {
      switch (step) {
        case 1:
          return <CadastroForm
            legalType={legalType}
            onLegalTypeChange={(t) => { setLegalType(t); setStep(1); }}
            defaultValues={cadastro ?? undefined}
            onCancel={onBack}
            onNext={(v) => { setCadastro(v); setStep(2); }}
          />;
        case 2:
          return <AddressForm
            title="Endereço residencial"
            defaultValues={address ?? undefined}
            onBack={() => setStep(1)}
            onNext={(v) => { setAddress(v); setStep(3); }}
          />;
        case 3:
          return <Step3BankAccount
            ownerLegalType={legalType}
            ownerDocument={cadastro?.document ?? ""}
            defaultValues={bank ?? undefined}
            onBack={() => setStep(2)}
            onNext={(v) => { setBank(v); setStep(4); }}
          />;
        case 4:
          return <AntecipationTransferStep
            defaultValues={settlement ?? DEFAULT_SETTLEMENT}
            onBack={() => setStep(3)}
            onNext={(v) => { setSettlement(v); setStep(5); }}
          />;
        case 5:
          return <div className="space-y-4">
            <Step2Documents
              legalType={legalType}
              restaurantId={restaurantId}
              onBack={() => setStep(4)}
              onNext={submit}
            />
            {submitting && <p className="text-sm text-muted-foreground">Enviando solicitação...</p>}
          </div>;
      }
    }
    return null;
  };

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertDescription>
          Preencha exatamente como aparece nos documentos. Seus dados são usados apenas para criar sua conta de recebimento. Equipe Marketize valida e ativa em até 1 dia útil.
        </AlertDescription>
      </Alert>

      <ol className="flex items-center justify-between gap-2 border-b pb-4 mb-2">
        {stepsList.map((s) => {
          const Icon = s.icon;
          const active = step === s.id;
          const done = step > s.id;
          return (
            <li key={s.id} className="flex-1 flex flex-col items-center gap-1 min-w-0">
              <div className={`h-8 w-8 rounded-full flex items-center justify-center border ${
                active ? "bg-primary text-primary-foreground border-primary"
                  : done ? "bg-primary/20 border-primary/40 text-primary"
                  : "bg-muted border-border text-muted-foreground"
              }`}>
                <Icon className="h-4 w-4" />
              </div>
              <span className={`text-[11px] truncate ${active ? "font-medium" : "text-muted-foreground"}`}>{s.label}</span>
            </li>
          );
        })}
      </ol>

      {renderStep()}
    </div>
  );
}

function CadastroForm({
  legalType, onLegalTypeChange, defaultValues, onCancel, onNext,
}: {
  legalType: "pf" | "pj";
  onLegalTypeChange: (t: "pf" | "pj") => void;
  defaultValues?: Partial<CadastroValues>;
  onCancel: () => void;
  onNext: (v: CadastroValues) => void;
}) {
  const form = useForm<CadastroValues>({
    resolver: zodResolver(cadastroSchema),
    defaultValues: {
      document: "", legal_name: "", trading_name: "", description: "", website: "",
      email: "", phone: { ...EMPTY_PHONE },
      monthly_revenue: 0, annual_revenue: 0,
      company_type: legalType === "pj" ? "LTDA" : undefined, founding_date: "",
      birth_date: "", mother_name: "", occupation: "",
      ...defaultValues,
      legal_type: legalType,
    },
  });
  const phone = form.watch("phone") as PhoneValue;

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onNext)}>
        <div className="space-y-2">
          <Label>Tipo de cadastro</Label>
          <RadioGroup value={legalType} onValueChange={(v) => onLegalTypeChange(v as "pf" | "pj")} className="flex gap-4">
            <div className="flex items-center gap-2"><RadioGroupItem value="pf" id="rt-pf" /><Label htmlFor="rt-pf">Pessoa Física</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem value="pj" id="rt-pj" /><Label htmlFor="rt-pj">Pessoa Jurídica</Label></div>
          </RadioGroup>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField control={form.control} name="document" render={({ field }) => (
            <FormItem>
              <FormLabel>{legalType === "pf" ? "CPF" : "CNPJ"}</FormLabel>
              <FormControl><Input
                value={legalType === "pf" ? maskCPF(field.value || "") : maskCNPJ(field.value || "")}
                onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
                placeholder={legalType === "pf" ? "000.000.000-00" : "00.000.000/0000-00"}
              /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="legal_name" render={({ field }) => (
            <FormItem>
              <FormLabel>{legalType === "pf" ? "Nome completo" : "Razão social"}</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormDescription className="text-xs">
                {legalType === "pf" ? "Como aparece no RG/CNH." : "Como está registrada na Receita Federal."}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )} />

          {legalType === "pj" && (
            <>
              <FormField control={form.control} name="trading_name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome fantasia</FormLabel>
                  <FormControl><Input {...field} /></FormControl>
                  <FormDescription className="text-xs">Nome pelo qual o restaurante é conhecido.</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="company_type" render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo societário</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger></FormControl>
                    <SelectContent>{COMPANY_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="founding_date" render={({ field }) => (
                <FormItem>
                  <FormLabel>Data de fundação</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormDescription className="text-xs">Conforme cartão CNPJ.</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="annual_revenue" render={({ field }) => (
                <FormItem>
                  <FormLabel>Faturamento anual estimado</FormLabel>
                  <FormControl>
                    <CurrencyInput value={Number(field.value) || 0} onChange={(v) => field.onChange(v)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </>
          )}

          {legalType === "pf" && (
            <>
              <FormField control={form.control} name="birth_date" render={({ field }) => (
                <FormItem>
                  <FormLabel>Data de nascimento</FormLabel>
                  <FormControl><Input type="date" {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="mother_name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Nome completo da mãe</FormLabel>
                  <FormControl><Input {...field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="occupation" render={({ field }) => (
                <FormItem>
                  <FormLabel>Área de atuação / função</FormLabel>
                  <FormControl><Input {...field} placeholder="Ex.: Comerciante, Restaurateur" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </>
          )}

          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail</FormLabel>
              <FormControl><Input type="email" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <div>
            <PhoneFieldGroup
              label="Telefone"
              value={phone}
              onChange={(p) => form.setValue("phone", p, { shouldValidate: true })}
              error={(form.formState.errors.phone as any)?.message || (form.formState.errors.phone as any)?.area_code?.message || (form.formState.errors.phone as any)?.number?.message}
            />
          </div>

          <FormField control={form.control} name="monthly_revenue" render={({ field }) => (
            <FormItem>
              <FormLabel>Faturamento mensal estimado</FormLabel>
              <FormControl>
                <CurrencyInput value={Number(field.value) || 0} onChange={(v) => field.onChange(v)} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="description" render={({ field }) => (
            <FormItem>
              <FormLabel>Descrição (opcional)</FormLabel>
              <FormControl><Input {...field} placeholder="Ex.: Hamburgueria delivery" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="website" render={({ field }) => (
            <FormItem>
              <FormLabel>Site (opcional)</FormLabel>
              <FormControl><Input {...field} placeholder="https://..." /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Voltar</Button>
          <Button type="submit">Avançar</Button>
        </div>
      </form>
    </Form>
  );
}

function AddressForm({ title, defaultValues, onBack, onNext }: {
  title: string;
  defaultValues?: Partial<AddressValues>;
  onBack: () => void;
  onNext: (v: AddressValues) => void;
}) {
  const form = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      cep: "", street: "", number: "", no_number: false, complement: "", reference_point: "",
      neighborhood: "", city: "", state: "",
      ...defaultValues,
    },
  });
  const noNumber = form.watch("no_number");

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

  const submit = (v: AddressValues) => {
    if (v.no_number) v.number = "S/N";
    onNext(v);
  };

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
        <p className="text-sm font-medium">{title}</p>
        <div className="grid gap-4 md:grid-cols-3">
          <FormField control={form.control} name="cep" render={({ field }) => (
            <FormItem>
              <FormLabel>CEP</FormLabel>
              <FormControl><Input
                value={maskCEP(field.value || "")}
                onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); field.onChange(d); if (d.length === 8) lookupCep(d); }}
                placeholder="00000-000"
              /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="street" render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel>Logradouro</FormLabel>
              <FormControl><Input {...field} placeholder="Rua, avenida..." /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="number" render={({ field }) => (
            <FormItem>
              <FormLabel>Número</FormLabel>
              <FormControl><Input {...field} disabled={noNumber} value={noNumber ? "S/N" : field.value} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="no_number" render={({ field }) => (
            <FormItem className="flex items-end gap-2 pb-1">
              <FormControl>
                <div className="flex items-center gap-2 h-10">
                  <Checkbox id="no-number" checked={!!field.value} onCheckedChange={(c) => field.onChange(!!c)} />
                  <Label htmlFor="no-number" className="text-sm">Sem número (S/N)</Label>
                </div>
              </FormControl>
            </FormItem>
          )} />
          <FormField control={form.control} name="complement" render={({ field }) => (
            <FormItem>
              <FormLabel>Complemento</FormLabel>
              <FormControl><Input {...field} placeholder="Sala, bloco, andar..." /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="neighborhood" render={({ field }) => (
            <FormItem>
              <FormLabel>Bairro</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="city" render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel>Cidade</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="state" render={({ field }) => (
            <FormItem>
              <FormLabel>UF</FormLabel>
              <FormControl><Input {...field} maxLength={2} onChange={(e) => field.onChange(e.target.value.toUpperCase().slice(0, 2))} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="reference_point" render={({ field }) => (
            <FormItem className="md:col-span-3">
              <FormLabel>Ponto de referência (opcional)</FormLabel>
              <FormControl><Input {...field} placeholder="Ex.: Próximo ao mercado" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
          <Button type="submit">Avançar</Button>
        </div>
      </form>
    </Form>
  );
}