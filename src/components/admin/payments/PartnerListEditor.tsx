import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, UserCircle2, Star } from "lucide-react";
import { isValidCPF, maskCPF, maskCEP } from "@/lib/masks";
import { PhoneFieldGroup, EMPTY_PHONE, isValidPhone, type PhoneValue } from "./PhoneFieldGroup";

export interface PartnerEntry {
  full_name: string;
  cpf: string;
  birth_date: string;
  mother_name: string;
  email: string;
  phone: PhoneValue;
  occupation: string;
  participation_pct: number;
  is_primary: boolean;
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export const EMPTY_PARTNER: PartnerEntry = {
  full_name: "", cpf: "", birth_date: "", mother_name: "", email: "",
  phone: { ...EMPTY_PHONE }, occupation: "", participation_pct: 0,
  is_primary: false, cep: "", street: "", number: "", complement: "",
  neighborhood: "", city: "", state: "",
};

function partnerErrors(p: PartnerEntry): string[] {
  const errs: string[] = [];
  if (p.full_name.trim().length < 2) errs.push("Nome completo");
  if (!isValidCPF(p.cpf)) errs.push("CPF válido");
  if (!p.birth_date) errs.push("Data de nascimento");
  if (p.mother_name.trim().length < 2) errs.push("Nome da mãe");
  if (!/^\S+@\S+\.\S+$/.test(p.email)) errs.push("E-mail válido");
  if (!isValidPhone(p.phone)) errs.push("Telefone");
  if (p.occupation.trim().length < 2) errs.push("Ocupação");
  if (p.cep.replace(/\D/g, "").length !== 8) errs.push("CEP");
  if (p.street.trim().length < 2) errs.push("Rua");
  if (!p.number.trim()) errs.push("Número");
  if (!p.neighborhood.trim()) errs.push("Bairro");
  if (p.city.trim().length < 2) errs.push("Cidade");
  if (p.state.length !== 2) errs.push("UF");
  return errs;
}

interface Props {
  defaultValues?: PartnerEntry[];
  onBack: () => void;
  onNext: (partners: PartnerEntry[]) => void;
}

export function PartnerListEditor({ defaultValues, onBack, onNext }: Props) {
  const [partners, setPartners] = useState<PartnerEntry[]>(
    defaultValues && defaultValues.length > 0 ? defaultValues : [{ ...EMPTY_PARTNER, is_primary: true }],
  );
  const [error, setError] = useState<string | null>(null);
  const [openIndex, setOpenIndex] = useState<number>(0);

  const update = (idx: number, patch: Partial<PartnerEntry>) => {
    setPartners((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const setPrimary = (idx: number) => {
    setPartners((prev) => prev.map((p, i) => ({ ...p, is_primary: i === idx })));
  };

  const add = () => {
    setPartners((prev) => [...prev, { ...EMPTY_PARTNER }]);
    setOpenIndex(partners.length);
  };

  const remove = (idx: number) => {
    if (partners.length === 1) return;
    setPartners((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      // Garantir um responsável
      if (!next.some((p) => p.is_primary)) next[0].is_primary = true;
      return next;
    });
  };

  const lookupCep = async (idx: number, raw: string) => {
    const cep = raw.replace(/\D/g, "");
    if (cep.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await res.json();
      if (data?.erro) return;
      update(idx, {
        street: data.logradouro || "",
        neighborhood: data.bairro || "",
        city: data.localidade || "",
        state: (data.uf || "").toUpperCase(),
      });
    } catch { /* silent */ }
  };

  const submit = () => {
    if (!partners.some((p) => p.is_primary)) {
      setError("Marque um sócio como responsável pela conta.");
      return;
    }
    for (let i = 0; i < partners.length; i++) {
      const errs = partnerErrors(partners[i]);
      if (errs.length > 0) {
        setOpenIndex(i);
        setError(`Sócio ${i + 1}: complete ${errs.join(", ")}.`);
        return;
      }
    }
    setError(null);
    onNext(partners);
  };

  return (
    <div className="space-y-4">
      <Alert>
        <UserCircle2 className="h-4 w-4" />
        <AlertDescription>
          Cadastre todos os sócios da empresa, exatamente como estão no contrato social. Marque <strong>um</strong> como responsável pela conta — esse será o titular oficial perante a Pagar.me.
        </AlertDescription>
      </Alert>

      {partners.map((p, idx) => {
        const open = openIndex === idx;
        return (
          <Card key={idx} className={p.is_primary ? "border-primary/50" : ""}>
            <CardContent className="pt-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setOpenIndex(open ? -1 : idx)}
                  className="flex items-center gap-2 text-left flex-1 min-w-0"
                >
                  <UserCircle2 className="h-4 w-4 shrink-0" />
                  <span className="font-medium truncate">{p.full_name || `Sócio ${idx + 1}`}</span>
                  {p.is_primary && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-primary">
                      <Star className="h-3 w-3 fill-current" /> Responsável
                    </span>
                  )}
                </button>
                {partners.length > 1 && (
                  <Button type="button" size="icon" variant="ghost" onClick={() => remove(idx)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                )}
              </div>

              {open && (
                <div className="space-y-3 border-t pt-3">
                  <div className="flex items-center gap-2">
                    <Checkbox
                      id={`primary-${idx}`}
                      checked={p.is_primary}
                      onCheckedChange={(c) => c && setPrimary(idx)}
                    />
                    <Label htmlFor={`primary-${idx}`} className="text-sm">Sócio responsável pela conta</Label>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <Label className="text-xs">Nome completo</Label>
                      <Input value={p.full_name} onChange={(e) => update(idx, { full_name: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs">CPF</Label>
                      <Input
                        value={maskCPF(p.cpf)}
                        onChange={(e) => update(idx, { cpf: e.target.value.replace(/\D/g, "") })}
                        placeholder="000.000.000-00"
                      />
                    </div>
                    <div>
                      <Label className="text-xs">Data de nascimento</Label>
                      <Input type="date" value={p.birth_date} onChange={(e) => update(idx, { birth_date: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs">Nome da mãe</Label>
                      <Input value={p.mother_name} onChange={(e) => update(idx, { mother_name: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs">E-mail pessoal</Label>
                      <Input type="email" value={p.email} onChange={(e) => update(idx, { email: e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs">Ocupação profissional</Label>
                      <Input value={p.occupation} onChange={(e) => update(idx, { occupation: e.target.value })} placeholder="Ex.: Empresário" />
                    </div>
                    <div>
                      <Label className="text-xs">Participação societária (%)</Label>
                      <Input
                        type="number" min={0} max={100} step="0.01"
                        value={p.participation_pct}
                        onChange={(e) => update(idx, { participation_pct: Number(e.target.value) || 0 })}
                      />
                    </div>
                    <PhoneFieldGroup
                      label="Telefone pessoal"
                      value={p.phone}
                      onChange={(phone) => update(idx, { phone })}
                    />
                  </div>

                  <div className="border-t pt-3">
                    <p className="text-xs font-medium mb-2">Endereço residencial</p>
                    <div className="grid gap-3 md:grid-cols-3">
                      <div>
                        <Label className="text-xs">CEP</Label>
                        <Input
                          value={maskCEP(p.cep)}
                          onChange={(e) => {
                            const d = e.target.value.replace(/\D/g, "");
                            update(idx, { cep: d });
                            if (d.length === 8) lookupCep(idx, d);
                          }}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs">Rua</Label>
                        <Input value={p.street} onChange={(e) => update(idx, { street: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs">Número</Label>
                        <Input value={p.number} onChange={(e) => update(idx, { number: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs">Complemento</Label>
                        <Input value={p.complement} onChange={(e) => update(idx, { complement: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs">Bairro</Label>
                        <Input value={p.neighborhood} onChange={(e) => update(idx, { neighborhood: e.target.value })} />
                      </div>
                      <div className="md:col-span-2">
                        <Label className="text-xs">Cidade</Label>
                        <Input value={p.city} onChange={(e) => update(idx, { city: e.target.value })} />
                      </div>
                      <div>
                        <Label className="text-xs">UF</Label>
                        <Input
                          value={p.state}
                          maxLength={2}
                          onChange={(e) => update(idx, { state: e.target.value.toUpperCase().slice(0, 2) })}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}

      <Button type="button" variant="outline" onClick={add} className="w-full">
        <Plus className="h-4 w-4 mr-2" /> Adicionar sócio
      </Button>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex justify-between pt-2">
        <Button type="button" variant="ghost" onClick={onBack}>Voltar</Button>
        <Button type="button" onClick={submit}>Avançar</Button>
      </div>
    </div>
  );
}