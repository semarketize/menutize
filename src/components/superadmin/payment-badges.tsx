import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const SUCCESS = "bg-success/15 text-success border-success/30";
const WARN = "bg-warning/15 text-warning border-warning/30";
const INFO = "bg-primary/15 text-primary border-primary/30";
const DANGER = "bg-destructive/15 text-destructive border-destructive/30";
const NEUTRAL = "bg-muted text-muted-foreground border-border";

const RECIPIENT_VARIANTS: Record<string, { label: string; className: string }> = {
  active: { label: "Ativo", className: SUCCESS },
  registration: { label: "Registro", className: INFO },
  affiliation: { label: "Em análise (72h)", className: WARN },
  under_review: { label: "Revisão", className: WARN },
  refused: { label: "Recusado", className: DANGER },
  suspended: { label: "Suspenso", className: DANGER },
  blocked: { label: "Bloqueado", className: DANGER },
  inactive: { label: "Inativo", className: NEUTRAL },
  pending: { label: "Pendente", className: NEUTRAL },
};

export function RecipientStatusBadge({ status }: { status: string | null | undefined }) {
  const key = String(status || "pending").toLowerCase();
  const v = RECIPIENT_VARIANTS[key] || { label: status || "—", className: "bg-muted text-muted-foreground border-border" };
  return <Badge variant="outline" className={cn("border", v.className)}>{v.label}</Badge>;
}

const TX_VARIANTS: Record<string, { label: string; className: string }> = {
  paid: { label: "Pago", className: SUCCESS },
  captured: { label: "Capturado", className: SUCCESS },
  approved: { label: "Aprovado", className: SUCCESS },
  authorized: { label: "Autorizado", className: INFO },
  pending: { label: "Pendente", className: WARN },
  failed: { label: "Falhou", className: DANGER },
  cancelled: { label: "Cancelado", className: NEUTRAL },
  refunded: { label: "Reembolsado", className: INFO },
  chargeback: { label: "Chargeback", className: DANGER },
};

export function TransactionStatusBadge({ status }: { status: string | null | undefined }) {
  const key = String(status || "pending").toLowerCase();
  const v = TX_VARIANTS[key] || { label: status || "—", className: "bg-muted text-muted-foreground border-border" };
  return <Badge variant="outline" className={cn("border", v.className)}>{v.label}</Badge>;
}

export function WebhookEventBadge({
  processed,
  signatureValid,
}: {
  processed: boolean;
  signatureValid: boolean | null;
}) {
  if (signatureValid === false) {
    return <Badge variant="outline" className={cn("border", DANGER)}>Assinatura inválida</Badge>;
  }
  if (!processed) {
    return <Badge variant="outline" className={cn("border", WARN)}>Pendente</Badge>;
  }
  return <Badge variant="outline" className={cn("border", SUCCESS)}>Processado</Badge>;
}

export function WithdrawStatusBadge({ status }: { status: string | null | undefined }) {
  const key = String(status || "pending").toLowerCase();
  const map: Record<string, { label: string; className: string }> = {
    pending: { label: "Pendente", className: WARN },
    transferred: { label: "Transferido", className: SUCCESS },
    completed: { label: "Concluído", className: SUCCESS },
    failed: { label: "Falhou", className: DANGER },
    cancelled: { label: "Cancelado", className: NEUTRAL },
  };
  const v = map[key] || { label: status || "—", className: NEUTRAL };
  return <Badge variant="outline" className={cn("border", v.className)}>{v.label}</Badge>;
}