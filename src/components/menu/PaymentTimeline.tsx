import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Clock,
  CheckCircle2,
  ShieldCheck,
  XCircle,
  Wallet,
  AlertTriangle,
  CircleDot,
} from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;

type Tone = "muted" | "info" | "success" | "warning" | "destructive";

interface TimelineEvent {
  key: string;
  label: string;
  description?: string;
  at: string;
  Icon: typeof Clock;
  tone: Tone;
}

const toneStyles: Record<Tone, { dot: string; icon: string; label: string }> = {
  muted: {
    dot: "bg-muted text-muted-foreground",
    icon: "text-muted-foreground",
    label: "text-foreground",
  },
  info: {
    dot: "bg-blue-100 text-blue-700",
    icon: "text-blue-700",
    label: "text-blue-900",
  },
  success: {
    dot: "bg-green-100 text-green-700",
    icon: "text-green-700",
    label: "text-green-900",
  },
  warning: {
    dot: "bg-amber-100 text-amber-700",
    icon: "text-amber-700",
    label: "text-amber-900",
  },
  destructive: {
    dot: "bg-destructive/10 text-destructive",
    icon: "text-destructive",
    label: "text-destructive",
  },
};

function buildEvents(order: Order): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // Pedido criado — sempre presente.
  if (order.created_at) {
    events.push({
      key: "created",
      label: "Pedido recebido",
      description: "Aguardando início do pagamento.",
      at: order.created_at,
      Icon: CircleDot,
      tone: "muted",
    });
  }

  // Autorização (cartão / pré-aprovação).
  if (order.payment_authorized_at) {
    events.push({
      key: "authorized",
      label: "Pagamento autorizado",
      description: "Operadora autorizou o valor — aguardando captura.",
      at: order.payment_authorized_at,
      Icon: ShieldCheck,
      tone: "info",
    });
  }

  // Captura efetiva (quando difere de paid_at).
  if (
    order.payment_captured_at &&
    order.payment_captured_at !== order.paid_at
  ) {
    events.push({
      key: "captured",
      label: "Pagamento capturado",
      description: "Valor capturado pela operadora.",
      at: order.payment_captured_at,
      Icon: ShieldCheck,
      tone: "info",
    });
  }

  // Confirmação final (PIX pago / cartão aprovado).
  if (order.paid_at) {
    events.push({
      key: "paid",
      label: "Pagamento confirmado",
      description: "Pedido liberado para preparação.",
      at: order.paid_at,
      Icon: CheckCircle2,
      tone: "success",
    });
  }

  if (order.payment_failed_at) {
    events.push({
      key: "failed",
      label: "Pagamento recusado",
      description: "A tentativa de pagamento foi recusada.",
      at: order.payment_failed_at,
      Icon: XCircle,
      tone: "destructive",
    });
  }

  if (order.payment_cancelled_at) {
    events.push({
      key: "cancelled",
      label: "Pagamento cancelado",
      at: order.payment_cancelled_at,
      Icon: XCircle,
      tone: "destructive",
    });
  }

  if (order.payment_refunded_at) {
    events.push({
      key: "refunded",
      label: "Pagamento estornado",
      description: "Valor devolvido pela operadora.",
      at: order.payment_refunded_at,
      Icon: Wallet,
      tone: "muted",
    });
  }

  if (order.payment_chargeback_at) {
    events.push({
      key: "chargeback",
      label: "Chargeback registrado",
      at: order.payment_chargeback_at,
      Icon: AlertTriangle,
      tone: "destructive",
    });
  }

  // Pendente: ainda não pago e existe expiração futura — informa prazo.
  const isFinalized =
    !!order.paid_at ||
    !!order.payment_failed_at ||
    !!order.payment_cancelled_at ||
    !!order.payment_refunded_at;
  if (
    !isFinalized &&
    order.payment_status === "awaiting_payment" &&
    order.payment_expires_at
  ) {
    const expiresAt = new Date(order.payment_expires_at);
    const expired = expiresAt.getTime() < Date.now();
    events.push({
      key: "expires",
      label: expired ? "Pagamento expirado" : "Aguardando pagamento",
      description: expired
        ? "O prazo para pagamento terminou."
        : `Prazo para pagar: ${format(expiresAt, "dd/MM 'às' HH:mm", { locale: ptBR })}`,
      at: order.payment_expires_at,
      Icon: Clock,
      tone: expired ? "destructive" : "warning",
    });
  }

  // Ordena cronologicamente.
  return events.sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime()
  );
}

export function PaymentTimeline({ order }: { order: Order }) {
  const events = buildEvents(order);
  // Só faz sentido mostrar histórico se houver mais de um evento real
  // (além do "Pedido recebido" inicial).
  if (events.length < 2) return null;

  return (
    <div className="mt-3 border-t pt-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        Histórico do pagamento
      </p>
      <ol className="space-y-2.5">
        {events.map((ev, idx) => {
          const styles = toneStyles[ev.tone];
          const Icon = ev.Icon;
          const isLast = idx === events.length - 1;
          return (
            <li key={ev.key} className="flex gap-2.5 relative">
              <div className="flex flex-col items-center">
                <div
                  className={`shrink-0 inline-flex h-6 w-6 items-center justify-center rounded-full ${styles.dot}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                {!isLast && (
                  <div className="w-px flex-1 bg-border my-1 min-h-[10px]" />
                )}
              </div>
              <div className="min-w-0 flex-1 pb-0.5">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <p className={`text-xs font-semibold ${styles.label}`}>
                    {ev.label}
                  </p>
                  <span className="text-[11px] text-muted-foreground">
                    {format(new Date(ev.at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                  </span>
                </div>
                {ev.description && (
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    {ev.description}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default PaymentTimeline;