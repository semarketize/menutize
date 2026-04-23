import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";
import { isValidCPF, maskCPF, maskCNPJ } from "@/lib/masks";

function isValidCNPJ(value: string) {
  const cnpj = value.replace(/\D/g, "");
  if (cnpj.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (slice: number) => {
    let sum = 0;
    let pos = slice - 7;
    for (let i = slice; i >= 1; i--) {
      sum += Number(cnpj[slice - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

const BANKS: { code: string; name: string }[] = [
  { code: "001", name: "Banco do Brasil" },
  { code: "033", name: "Santander" },
  { code: "104", name: "Caixa Econômica" },
  { code: "237", name: "Bradesco" },
  { code: "260", name: "Nu Pagamentos (Nubank)" },
  { code: "323", name: "Mercado Pago" },
  { code: "336", name: "C6 Bank" },
  { code: "341", name: "Itaú" },
  { code: "077", name: "Inter" },
  { code: "212", name: "Banco Original" },
  { code: "380", name: "PicPay" },
  { code: "748", name: "Sicredi" },
  { code: "756", name: "Sicoob" },
];

const schema = z.object({
  bank_code: z.string().length(3, "Selecione um banco"),
  agency: z.string().min(1).max(5),
  agency_dv: z.string().max(1).optional(),
  account: z.string().min(1).max(13),
  account_dv: z.string().min(1).max(2),
  type: z.enum(["checking", "savings", "checking_joint", "savings_joint"]),
  holder_name: z.string().min(2, "Nome do titular").max(255),
  holder_document: z.string().min(1, "CPF/CNPJ obrigatório"),
  holder_type: z.enum(["pf", "pj"]),
}).refine((d) => d.holder_type === "pf" ? isValidCPF(d.holder_document) : isValidCNPJ(d.holder_document), {
  message: "Documento do titular inválido",
  path: ["holder_document"],
});

export type Step3Values = z.infer<typeof schema>;

interface Props {
  defaultValues?: Partial<Step3Values>;
  ownerLegalType: "pf" | "pj";
  ownerDocument: string;
  onBack: () => void;
  onNext: (values: Step3Values) => void;
}

export function Step3BankAccount({ defaultValues, ownerLegalType, ownerDocument, onBack, onNext }: Props) {
  const form = useForm<Step3Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      bank_code: "",
      agency: "",
      agency_dv: "",
      account: "",
      account_dv: "",
      type: "checking",
      holder_name: "",
      holder_document: ownerDocument || "",
      holder_type: ownerLegalType,
      ...defaultValues,
    },
  });

  const holderType = form.watch("holder_type");
  const holderDocWatched = form.watch("holder_document");
  const docMismatch = (holderDocWatched || "").replace(/\D/g, "") !== (ownerDocument || "").replace(/\D/g, "");

  const submit = (values: Step3Values) => {
    // Não bloqueamos se o documento do titular for diferente — apenas avisamos.
    // A Pagar.me aceita conta de terceiros em alguns casos; o super admin valida no detalhe.
    onNext(values);
  };

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(submit)}>
        <FormField control={form.control} name="bank_code" render={({ field }) => (
          <FormItem>
            <FormLabel>Banco</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl><SelectTrigger><SelectValue placeholder="Selecione o banco" /></SelectTrigger></FormControl>
              <SelectContent>
                {BANKS.map((b) => (
                  <SelectItem key={b.code} value={b.code}>{b.code} • {b.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )} />

        <div className="grid gap-3 md:grid-cols-3">
          <FormField control={form.control} name="agency" render={({ field }) => (
            <FormItem>
              <FormLabel>Agência</FormLabel>
              <FormControl><Input {...field} maxLength={5} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="agency_dv" render={({ field }) => (
            <FormItem>
              <FormLabel>Dígito agência</FormLabel>
              <FormControl><Input {...field} maxLength={1} placeholder="opcional" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="type" render={({ field }) => (
            <FormItem>
              <FormLabel>Tipo</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                <SelectContent>
                  <SelectItem value="checking">Conta corrente</SelectItem>
                  <SelectItem value="checking_joint">Conta corrente conjunta</SelectItem>
                  <SelectItem value="savings">Conta poupança</SelectItem>
                  <SelectItem value="savings_joint">Conta poupança conjunta</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <FormField control={form.control} name="account" render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel>Conta</FormLabel>
              <FormControl><Input {...field} maxLength={13} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="account_dv" render={({ field }) => (
            <FormItem>
              <FormLabel>Dígito conta</FormLabel>
              <FormControl><Input {...field} maxLength={2} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="border-t pt-4 grid gap-3 md:grid-cols-2">
          <FormField control={form.control} name="holder_name" render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel>Nome do titular</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="holder_document" render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel>{holderType === "pf" ? "CPF" : "CNPJ"} do titular</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={holderType === "pf" ? maskCPF(field.value || "") : maskCNPJ(field.value || "")}
                  onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {docMismatch && (
          <Alert className="border-amber-500/50 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription className="text-xs">
              O documento do titular da conta é diferente do documento principal. Isso é permitido pela Pagar.me em casos específicos (ex.: conta da empresa em nome do sócio), mas pode pedir comprovação extra. Confirme antes de continuar.
            </AlertDescription>
          </Alert>
        )}

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
          <Button type="submit">Avançar</Button>
        </div>
      </form>
    </Form>
  );
}