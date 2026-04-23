import { useMemo, useState } from "react";
import { CheckCircle2, Circle, ShieldCheck, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type ChecklistItem = {
  id: string;
  label: string;
  description: string;
  category: "regulacao" | "conta" | "dados" | "operacional";
  required: boolean;
};

const CHECKLIST: ChecklistItem[] = [
  {
    id: "cnpj_ativo",
    label: "CNPJ ativo e regular na Receita Federal",
    description: "Confirme em consulta ao CNPJ que a situação cadastral está 'ATIVA'. CNPJs suspensos ou baixados são reprovados pela análise da Pagar.me.",
    category: "regulacao",
    required: true,
  },
  {
    id: "cnae_compativel",
    label: "CNAE compatível com restaurante/alimentação",
    description: "O CNAE principal deve ser de alimentação (ex: 56.11-2/01, 56.20-1/04). CNAEs de risco (jogos, criptomoedas) podem ser recusados.",
    category: "regulacao",
    required: true,
  },
  {
    id: "socio_responsavel",
    label: "Documento do sócio responsável em mãos",
    description: "RG ou CNH (frente e verso, válidos) do sócio administrador que consta no contrato social.",
    category: "dados",
    required: true,
  },
  {
    id: "contrato_social",
    label: "Contrato social (ou MEI) atualizado",
    description: "Contrato social registrado ou Certificado MEI emitido nos últimos 90 dias. Aceitamos PDF ou foto legível.",
    category: "dados",
    required: true,
  },
  {
    id: "comprovante_endereco",
    label: "Comprovante de endereço da empresa (até 90 dias)",
    description: "Conta de água, luz, telefone ou contrato de aluguel no nome da empresa ou do sócio.",
    category: "dados",
    required: true,
  },
  {
    id: "conta_titularidade",
    label: "Conta bancária no mesmo CNPJ/CPF do cadastro",
    description: "A conta de repasse PRECISA ter o mesmo titular do cadastro Pagar.me. Conta de terceiros é automaticamente reprovada.",
    category: "conta",
    required: true,
  },
  {
    id: "conta_corrente",
    label: "Conta corrente (não poupança nem conta salário)",
    description: "Pagar.me só repassa para conta corrente PJ ou PF. Contas poupança, salário ou pagamento digital limitado podem falhar.",
    category: "conta",
    required: true,
  },
  {
    id: "dados_bancarios_conferidos",
    label: "Banco, agência e conta conferidos duas vezes",
    description: "Erro em dígito de conta atrasa o primeiro repasse em até 5 dias úteis. Confira no app do banco antes de salvar.",
    category: "conta",
    required: true,
  },
  {
    id: "faturamento_estimado",
    label: "Faturamento mensal estimado definido",
    description: "Informe um valor realista. Volumes muito acima da média do segmento podem disparar revisão manual e atrasar a aprovação.",
    category: "dados",
    required: true,
  },
  {
    id: "politica_estorno",
    label: "Política de estorno e cancelamento revisada",
    description: "Sua equipe entende os prazos (PIX ~60min, cartão até 90 dias) e tem scripts prontos para o atendimento.",
    category: "operacional",
    required: true,
  },
  {
    id: "fluxo_chargeback",
    label: "Fluxo de evidências para chargeback definido",
    description: "Você sabe onde anexar comprovantes de entrega, conversas e nota fiscal caso haja contestação. Disponível em cada pedido.",
    category: "operacional",
    required: true,
  },
  {
    id: "comunicacao_cliente",
    label: "Equipe treinada para comunicar prazos ao cliente",
    description: "Atendentes sabem informar 'PIX cai na hora' e 'reembolso em cartão pode levar 1 a 2 faturas' sem prometer prazos errados.",
    category: "operacional",
    required: false,
  },
];

const CATEGORY_META: Record<ChecklistItem["category"], { label: string; tone: string }> = {
  regulacao: { label: "Regulação", tone: "bg-primary/10 text-primary border-primary/20" },
  conta: { label: "Conta de repasse", tone: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20" },
  dados: { label: "Documentação", tone: "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20" },
  operacional: { label: "Operacional", tone: "bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20" },
};

const STORAGE_KEY = "marketize:payment-pre-activation-checklist";

function loadChecked(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function PreActivationChecklist() {
  const [checked, setChecked] = useState<Record<string, boolean>>(() => loadChecked());

  const toggle = (id: string, value: boolean) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: value };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const { totalRequired, doneRequired, totalAll, doneAll, missingRequired } = useMemo(() => {
    const required = CHECKLIST.filter((i) => i.required);
    const doneReq = required.filter((i) => checked[i.id]).length;
    const doneAll = CHECKLIST.filter((i) => checked[i.id]).length;
    return {
      totalRequired: required.length,
      doneRequired: doneReq,
      totalAll: CHECKLIST.length,
      doneAll,
      missingRequired: required.length - doneReq,
    };
  }, [checked]);

  const progress = Math.round((doneRequired / totalRequired) * 100);
  const ready = missingRequired === 0;

  const grouped = useMemo(() => {
    return CHECKLIST.reduce<Record<ChecklistItem["category"], ChecklistItem[]>>((acc, item) => {
      (acc[item.category] ||= []).push(item);
      return acc;
    }, { regulacao: [], conta: [], dados: [], operacional: [] });
  }, []);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-primary" /> Checklist pré-ativação
            </CardTitle>
            <CardDescription>
              Confirme cada item antes de iniciar o cadastro. Itens completos reduzem reprovações e atrasos na análise.
            </CardDescription>
          </div>
          <Badge variant={ready ? "default" : "secondary"} className="shrink-0">
            {doneRequired}/{totalRequired} obrigatórios
          </Badge>
        </div>
        <div className="space-y-1 pt-2">
          <Progress value={progress} className="h-2" />
          <p className="text-xs text-muted-foreground">
            {ready
              ? `Tudo pronto! ${doneAll}/${totalAll} itens marcados — você pode iniciar o cadastro com segurança.`
              : `Faltam ${missingRequired} item(ns) obrigatório(s) para liberar o cadastro com segurança.`}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!ready && doneRequired > 0 && (
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
            <span>
              Você pode iniciar o cadastro mesmo sem completar tudo, mas itens pendentes geram pedidos de complementação
              da Pagar.me e atrasam a aprovação.
            </span>
          </div>
        )}

        {(Object.keys(grouped) as ChecklistItem["category"][]).map((cat, idx) => {
          const items = grouped[cat];
          if (items.length === 0) return null;
          const meta = CATEGORY_META[cat];
          const catDone = items.filter((i) => checked[i.id]).length;
          return (
            <div key={cat} className="space-y-3">
              {idx > 0 && <Separator />}
              <div className="flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium", meta.tone)}>
                  {meta.label}
                </span>
                <span className="text-xs text-muted-foreground">{catDone}/{items.length}</span>
              </div>
              <ul className="space-y-2">
                {items.map((item) => {
                  const isChecked = !!checked[item.id];
                  return (
                    <li key={item.id}>
                      <label
                        htmlFor={`pac-${item.id}`}
                        className={cn(
                          "flex items-start gap-3 rounded-md border p-3 cursor-pointer transition-colors",
                          isChecked ? "bg-primary/5 border-primary/20" : "hover:bg-muted/40",
                        )}
                      >
                        <Checkbox
                          id={`pac-${item.id}`}
                          checked={isChecked}
                          onCheckedChange={(v) => toggle(item.id, v === true)}
                          className="mt-0.5"
                        />
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={cn("text-sm font-medium", isChecked && "text-muted-foreground line-through")}>
                              {item.label}
                            </span>
                            {!item.required && (
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5 h-4">
                                opcional
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
                        </div>
                        {isChecked ? (
                          <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="h-4 w-4 text-muted-foreground/40 shrink-0 mt-0.5" />
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}