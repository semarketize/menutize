import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const RECIPIENT_VARIANTS: Record<string, { label: string; className: string }> = {
  active: { label: "Ativo", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" },
  registration: { label: "Registro", className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30" },
  affiliation: { label: "Em análise (72h)", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  under_review: { label: "Revisão", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  refused: { label: "Recusado", className: "bg-destructive/15 text-destructive border-destructive/30" },
  suspended: { label: "Suspenso", className: "bg-destructive/15 text-destructive border-destructive/30" },
  blocked: { label: "Bloqueado", className: "bg-destructive/15 text-destructive border-destructive/30" },
  inactive: { label: "Inativo", className: "bg-muted text-muted-foreground border-border" },
  pending: { label: "Pendente", className: "bg-muted text-muted-foreground border-border" },
};

export function RecipientStatusBadge({ status }: { status: string | null | undefined }) {
  const key = String(status || "pending").toLowerCase();
  const v = RECIPIENT_VARIANTS[key] || { label: status || "—", className: "bg-muted text-muted-foreground border-border" };
  return <Badge variant="outline" className={cn("border", v.className)}>{v.label}</Badge>;
}

const TX_VARIANTS: Record<string, { label: string; className: string }> = {
  paid: { label: "Pago", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" },
  captured: { label: "Capturado", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" },
  approved: { label: "Aprovado", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" },
  authorized: { label: "Autorizado", className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30" },
  pending: { label: "Pendente", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
  failed: { label: "Falhou", className: "bg-destructive/15 text-destructive border-destructive/30" },
  cancelled: { label: "Cancelado", className: "bg-muted text-muted-foreground border-border" },
  refunded: { label: "Reembolsado", className: "bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/30" },
  chargeback: { label: "Chargeback", className: "bg-destructive/15 text-destructive border-destructive/30" },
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
    return (
      <Badge variant="outline" className="border border-destructive/30 bg-destructive/15 text-destructive">
        Assinatura inválida
      </Badge>
    );
  }
  if (!processed) {
    return (
      <Badge variant="outline" className="border border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-400">
        Pendente
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="border border-green-500/30 bg-green-500/15 text-green-700 dark:text-green-400">
      Processado
    </Badge>
  );
}

export function WithdrawStatusBadge({ status }: { status: string | null | undefined }) {
  const key = String(status || "pending").toLowerCase();
  const map: Record<string, { label: string; className: string }> = {
    pending: { label: "Pendente", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30" },
    transferred: { label: "Transferido", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" },
    completed: { label: "Concluído", className: "bg-green-500/15 text-green-700 dark:text-green-400 border-green-500/30" },
    failed: { label: "Falhou", className: "bg-destructive/15 text-destructive border-destructive/30" },
    cancelled: { label: "Cancelado", className: "bg-muted text-muted-foreground border-border" },
  };
  const v = map[key] || { label: status || "—", className: "bg-muted text-muted-foreground border-border" };
  return <Badge variant="outline" className={cn("border", v.className)}>{v.label}</Badge>;
}