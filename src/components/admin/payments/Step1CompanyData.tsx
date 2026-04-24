import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isValidCPF, maskCEP, maskCNPJ, maskCPF, maskPhone } from "@/lib/masks";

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

const schema = z.object({
  legal_type: z.enum(["pf", "pj"]),
  document: z.string().min(1, "Documento obrigatório"),
  legal_name: z.string().min(2, "Informe o nome ou razão social").max(255),
  trading_name: z.string().max(255).optional(),
  email: z.string().email("E-mail inválido").max(255),
  phone: z.string().min(10, "Telefone inválido"),
  monthly_revenue: z.coerce.number().min(0, "Faturamento inválido"),
  cep: z.string().min(8, "CEP inválido"),
  street: z.string().min(2, "Rua obrigatória"),
  number: z.string().min(1, "Número obrigatório"),
  complement: z.string().optional(),
  neighborhood: z.string().min(1, "Bairro obrigatório"),
  city: z.string().min(2, "Cidade obrigatória"),
  state: z.string().length(2, "UF inválida"),
}).refine((d) => d.legal_type === "pf" ? isValidCPF(d.document) : isValidCNPJ(d.document), {
  message: "Documento inválido para o tipo selecionado",
  path: ["document"],
});

export type Step1Values = z.infer<typeof schema>;

interface Props {
  defaultValues?: Partial<Step1Values>;
  onNext: (values: Step1Values) => void;
  onCancel: () => void;
}

export function Step1CompanyData({ defaultValues, onNext, onCancel }: Props) {
  const form = useForm<Step1Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      legal_type: "pj",
      document: "",
      legal_name: "",
      trading_name: "",
      email: "",
      phone: "",
      monthly_revenue: 0,
      cep: "",
      street: "",
      number: "",
      complement: "",
      neighborhood: "",
      city: "",
      state: "",
      ...defaultValues,
    },
  });

  const legalType = form.watch("legal_type");

  useEffect(() => {
    form.setValue("document", "");
  }, [legalType]); // eslint-disable-line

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
    } catch {
      // silent
    }
  };

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onNext)}>
        <div className="space-y-2">
          <Label>Tipo de cadastro</Label>
          <RadioGroup
            value={legalType}
            onValueChange={(v) => form.setValue("legal_type", v as "pf" | "pj")}
            className="flex gap-4"
          >
            <div className="flex items-center gap-2"><RadioGroupItem value="pf" id="t-pf" /><Label htmlFor="t-pf">Pessoa Física</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem value="pj" id="t-pj" /><Label htmlFor="t-pj">Pessoa Jurídica</Label></div>
          </RadioGroup>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <FormField control={form.control} name="document" render={({ field }) => (
            <FormItem>
              <FormLabel>{legalType === "pf" ? "CPF" : "CNPJ"}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={legalType === "pf" ? maskCPF(field.value || "") : maskCNPJ(field.value || "")}
                  onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
                  placeholder={legalType === "pf" ? "000.000.000-00" : "00.000.000/0000-00"}
                />
              </FormControl>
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
            <FormField control={form.control} name="trading_name" render={({ field }) => (
              <FormItem>
                <FormLabel>Nome fantasia</FormLabel>
                <FormControl><Input {...field} /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
          )}

          <FormField control={form.control} name="email" render={({ field }) => (
            <FormItem>
              <FormLabel>E-mail responsável</FormLabel>
              <FormControl><Input type="email" {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="phone" render={({ field }) => (
            <FormItem>
              <FormLabel>Telefone</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={maskPhone(field.value || "")}
                  onChange={(e) => field.onChange(e.target.value.replace(/\D/g, ""))}
                  placeholder="(11) 99999-9999"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="monthly_revenue" render={({ field }) => (
            <FormItem>
              <FormLabel>Faturamento mensal estimado</FormLabel>
              <FormControl>
                <CurrencyInput
                  value={Number(field.value) || 0}
                  onChange={(v) => field.onChange(v)}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="border-t pt-4 grid gap-4 md:grid-cols-3">
          <FormField control={form.control} name="cep" render={({ field }) => (
            <FormItem>
              <FormLabel>CEP</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={maskCEP(field.value || "")}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    field.onChange(digits);
                    if (digits.length === 8) lookupCep(digits);
                  }}
                  placeholder="00000-000"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="street" render={({ field }) => (
            <FormItem className="md:col-span-2">
              <FormLabel>Rua / Logradouro</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="number" render={({ field }) => (
            <FormItem>
              <FormLabel>Número</FormLabel>
              <FormControl><Input {...field} /></FormControl>
              <FormMessage />
            </FormItem>
          )} />

          <FormField control={form.control} name="complement" render={({ field }) => (
            <FormItem>
              <FormLabel>Complemento</FormLabel>
              <FormControl><Input {...field} /></FormControl>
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
              <FormControl>
                <Input
                  {...field}
                  maxLength={2}
                  onChange={(e) => field.onChange(e.target.value.toUpperCase().slice(0, 2))}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        <div className="flex justify-between pt-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancelar</Button>
          <Button type="submit">Avançar</Button>
        </div>
      </form>
    </Form>
  );
}