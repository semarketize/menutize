import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Info,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import {
  useRecipientStatus,
  type RecipientStatusValue,
} from "@/hooks/useRecipientStatus";
import { useRestaurant } from "@/hooks/useRestaurant";

interface StatusMeta {
  label: string;
  tone: "success" | "warning" | "danger" | "info";
  Icon: typeof CheckCircle2;
  description: string;
}

function describe(status: RecipientStatusValue, pagarmeStatus: string | null): StatusMeta {
  const raw = pagarmeStatus || status || "";
  switch (raw) {
    case "active":
      return {
        label: "Conta ativa",
        tone: "success",
        Icon: CheckCircle2,
        description:
          "Tudo certo! Você pode receber pagamentos online e solicitar saques normalmente.",
      };
    case "affiliation":
      return {
        label: "Em análise (até 72h)",
        tone: "warning",
        Icon: Clock,
        description:
          "Sua conta passou pelo pré-credenciamento e está aguardando a aprovação final da Pagar.me (até 72h após o cadastro). Você JÁ pode receber pagamentos. Os valores recebidos ficam guardados em 'A receber' e aparecerão no saldo disponível assim que a aprovação sair.",
      };
    case "registration":
      return {
        label: "Pré-credenciamento",
        tone: "warning",
        Icon: Clock,
        description:
          "A conta está em pré-credenciamento. Você já pode receber pagamentos, mas saques só serão liberados após o auto-credenciamento.",
      };
    case "refused":
      return {
        label: "Conta recusada",
        tone: "danger",
        Icon: XCircle,
        description:
          "A Pagar.me recusou esta conta no pré-credenciamento ou na afiliação. Pagamentos online e saques estão desativados. Entre em contato com o suporte para entender o motivo e enviar nova documentação.",
      };
    case "suspended":
      return {
        label: "Conta suspensa",
        tone: "danger",
        Icon: AlertTriangle,
        description:
          "Conta suspensa por pendências na afiliação ou inatividade. Pagamentos e saques estão bloqueados até resolver com a Pagar.me.",
      };
    case "blocked":
      return {
        label: "Conta bloqueada",
        tone: "danger",
        Icon: XCircle,
        description:
          "A Pagar.me detectou comportamento suspeito após sua conta estar ativa. Pagamentos e saques estão bloqueados.",
      };
    case "inactive":
      return {
        label: "Conta inativa",
        tone: "danger",
        Icon: XCircle,
        description:
          "A conta foi marcada como inativa após monitoramento. Pagamentos e saques estão bloqueados.",
      };
    case "pending":
      return {
        label: "Cadastro pendente",
        tone: "info",
        Icon: Info,
        description: "O cadastro do recebedor ainda não foi enviado para a Pagar.me.",
      };
    default:
      return {
        label: "Em análise",
        tone: "warning",
        Icon: Clock,
        description:
          "A conta está em análise pela Pagar.me. Atualize daqui a alguns instantes para ver o status mais recente.",
      };
  }
}

const toneClasses = {
  success: {
    border: "border-emerald-300",
    bg: "bg-emerald-50",
    text: "text-emerald-900",
    icon: "text-emerald-700",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-300",
  },
  warning: {
    border: "border-amber-300",
    bg: "bg-amber-50",
    text: "text-amber-900",
    icon: "text-amber-700",
    badge: "bg-amber-100 text-amber-900 border-amber-300",
  },
  danger: {
    border: "border-red-300",
    bg: "bg-red-50",
    text: "text-red-900",
    icon: "text-red-700",
    badge: "bg-red-100 text-red-900 border-red-300",
  },
  info: {
    border: "border-sky-300",
    bg: "bg-sky-50",
    text: "text-sky-900",
    icon: "text-sky-700",
    badge: "bg-sky-100 text-sky-900 border-sky-300",
  },
};

export function RecipientStatusCard() {
  const { restaurant } = useRestaurant();
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useRecipientStatus();
  const [syncing, setSyncing] = useState(false);

  if (isLoading) return null;
  if (!data || !data.externalRecipientId) return null;

  const meta = describe(data.status, data.pagarmeStatus);
  const tone = toneClasses[meta.tone];

  const handleSync = async () => {
    if (!restaurant?.id) return;
    setSyncing(true);
    try {
      const { data: result, error } = await supabase.functions.invoke(
        "pagarme-sync-recipient",
        { body: { restaurant_id: restaurant.id } },
      );
      if (error) {
        toast.error(
          (result as { error?: string } | null)?.error ||
            error.message ||
            "Falha ao sincronizar status.",
        );
        return;
      }
      const r = result as {
        normalized_status?: string;
        pagarme_status?: string;
        became_active?: boolean;
      };
      if (r?.became_active) {
        toast.success("🎉 Sua conta foi aprovada pela Pagar.me!");
      } else {
        toast.success(
          `Status atualizado: ${r?.pagarme_status || r?.normalized_status || "ok"}`,
        );
      }
      await Promise.all([
        refetch(),
        queryClient.invalidateQueries({ queryKey: ["pagarme-balance"] }),
        queryClient.invalidateQueries({ queryKey: ["restaurant-payment-public"] }),
        queryClient.invalidateQueries({
          queryKey: ["restaurant-payment-settings-status"],
        }),
      ]);
    } catch (e) {
      toast.error((e as Error).message || "Falha ao sincronizar.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Card className={`${tone.border} ${tone.bg} border-2 overflow-hidden`}>
      <CardContent className="p-5 space-y-4">
        <div className="flex items-start gap-3">
          <meta.Icon className={`h-6 w-6 shrink-0 mt-0.5 ${tone.icon}`} />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={`text-base font-semibold ${tone.text}`}>{meta.label}</h3>
              <Badge variant="outline" className={`text-[10px] ${tone.badge}`}>
                Pagar.me: {data.pagarmeStatus || data.status || "—"}
              </Badge>
              <Badge variant="outline" className={`text-[10px] ${tone.badge}`}>
                {data.canTransact ? "Recebe pagamentos" : "Não recebe"}
              </Badge>
              <Badge variant="outline" className={`text-[10px] ${tone.badge}`}>
                {data.canWithdraw ? "Pode sacar" : "Não pode sacar"}
              </Badge>
            </div>
            <p className={`mt-2 text-sm leading-relaxed ${tone.text}`}>
              {meta.description}
            </p>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <InfoRow
                label="Conta bancária"
                value={data.bankAccountMasked || "—"}
                tone={tone.text}
              />
              <InfoRow
                label="Liberação"
                value={
                  data.transferSchedule === "daily"
                    ? "Diária"
                    : data.transferSchedule === "weekly"
                      ? "Semanal"
                      : data.transferSchedule === "monthly"
                        ? "Mensal"
                        : data.transferSchedule || "—"
                }
                tone={tone.text}
              />
              <InfoRow
                label="Última verificação"
                value={
                  data.lastSyncedAt
                    ? format(new Date(data.lastSyncedAt), "dd/MM HH:mm", { locale: ptBR })
                    : "—"
                }
                tone={tone.text}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSync}
            disabled={syncing}
            className="bg-white/60"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            Atualizar status
          </Button>
        </div>

        <Accordion type="single" collapsible className="border-t pt-1">
          <AccordionItem value="explainer" className="border-0">
            <AccordionTrigger className={`text-xs font-medium hover:no-underline ${tone.text}`}>
              Como funciona seu dinheiro
            </AccordionTrigger>
            <AccordionContent className={`text-xs leading-relaxed space-y-3 ${tone.text}`}>
              <Step n={1} title="Cliente paga (PIX ou cartão)">
                A cobrança é aprovada quase instantaneamente.
              </Step>
              <Step n={2} title="Pagar.me processa o split">
                A taxa da plataforma e a do gateway são descontadas, o restante vai para a sua conta.
              </Step>
              <Step n={3} title="Aguardando liberação">
                <strong>PIX:</strong> liberado em D+1 útil. <strong>Cartão:</strong> liberado em D+30. Esses valores ficam em "A receber".
              </Step>
              <Step n={4} title="Disponível para saque">
                Quando o prazo expira E sua conta está aprovada (status active), o valor migra para "Disponível".
              </Step>
              <Step n={5} title="TED até a sua conta bancária">
                Ao solicitar saque, a Pagar.me envia em D+1 útil (taxa de TED da Pagar.me se aplica).
              </Step>
              <p className="pt-2 text-[11px] opacity-90">
                💡 <strong>Importante:</strong> enquanto sua conta estiver em <em>affiliation</em>, você consegue receber, mas o saque só é liberado depois da aprovação (até 72h após o cadastro).
              </p>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </CardContent>
    </Card>
  );
}

function InfoRow({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className={`${tone}`}>
      <p className="text-[10px] uppercase tracking-wide opacity-70">{label}</p>
      <p className="text-xs font-medium tabular-nums truncate">{value}</p>
    </div>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-2">
      <span className="shrink-0 w-5 h-5 rounded-full bg-white/70 border border-current/20 flex items-center justify-center text-[10px] font-bold">
        {n}
      </span>
      <div>
        <p className="font-semibold">{title}</p>
        <p className="opacity-90">{children}</p>
      </div>
    </div>
  );
}