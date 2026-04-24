import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ExternalLink, ShieldCheck, AlertTriangle, RotateCcw } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Link } from "react-router-dom";
import { fmtBRL, getTxVisual, PAYMENT_METHOD_LABEL } from "./financeiro-utils";
import type { PaymentTransactionRow } from "@/hooks/usePaymentTransactions";

interface TransactionDetailDrawerProps {
  tx: PaymentTransactionRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestRefund?: (tx: PaymentTransactionRow) => void;
}

export function TransactionDetailDrawer({
  tx,
  open,
  onOpenChange,
  onRequestRefund,
}: TransactionDetailDrawerProps) {
  if (!tx) return null;

  const visual = getTxVisual(tx.transaction_status);
  const meta = (tx.transaction_metadata as Record<string, unknown> | null) || {};
  const split = (tx.split_snapshot as Record<string, unknown> | null) || {};

  const totalFees =
    Number(tx.gateway_fee_amount || 0) + Number(tx.platform_fee_amount || 0);

  const canRefund = tx.transaction_status === "paid";

  const events: { at: string | null; label: string; tone: "default" | "success" | "destructive" }[] = [
    { at: tx.created_at, label: "Cobrança criada", tone: "default" },
    { at: tx.authorized_at, label: "Autorizada", tone: "default" },
    { at: tx.captured_at, label: "Capturada", tone: "default" },
    { at: tx.paid_at, label: "Pagamento confirmado", tone: "success" },
    { at: tx.failed_at, label: "Falhou", tone: "destructive" },
    { at: tx.cancelled_at, label: "Cancelada", tone: "destructive" },
    { at: tx.refunded_at, label: "Estornada", tone: "destructive" },
    { at: tx.chargeback_at, label: "Chargeback", tone: "destructive" },
  ].filter((e) => !!e.at) as typeof events;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        <SheetHeader className="space-y-2 pb-2">
          <div className="flex items-start justify-between gap-2">
            <SheetTitle className="text-base">
              Pedido #{tx.order?.order_number ?? "—"}
            </SheetTitle>
            <Badge variant="outline" className={`text-[11px] ${visual.badgeClass}`}>
              <span className={`inline-block h-1.5 w-1.5 rounded-full mr-1 ${visual.dotClass}`} />
              {visual.label}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Provedor: <span className="font-mono">{tx.provider}</span> •{" "}
            {PAYMENT_METHOD_LABEL[tx.payment_method || ""] || tx.payment_method || "—"}
          </p>
        </SheetHeader>

        <div className="space-y-5 py-4">
          {/* Customer */}
          {tx.order && (
            <Section title="Cliente">
              <Row label="Nome" value={tx.order.customer_name || "—"} />
              <Row label="Telefone" value={tx.order.customer_phone || "—"} mono />
            </Section>
          )}

          {/* Money */}
          <Section title="Valores">
            <Row label="Bruto" value={fmtBRL(tx.amount_gross)} />
            <Row label="Taxa Pagar.me" value={`- ${fmtBRL(tx.gateway_fee_amount)}`} muted />
            <Row label="Taxa plataforma" value={`- ${fmtBRL(tx.platform_fee_amount)}`} muted />
            <Row label="Total de taxas" value={`- ${fmtBRL(totalFees)}`} muted />
            <Separator className="my-1" />
            <Row label="Líquido recebido" value={fmtBRL(tx.amount_net)} bold success />
          </Section>

          {/* Provider IDs */}
          <Section title="Identificadores Pagar.me">
            <Row label="Charge" value={tx.external_charge_id || "—"} mono />
            <Row label="Order" value={tx.external_checkout_id || "—"} mono />
            <Row label="PIX/Tx" value={tx.external_pix_id || "—"} mono />
          </Section>

          {/* Provider metadata */}
          {Object.keys(meta).length > 0 && (
            <Section title="Metadados da operadora" icon={ShieldCheck}>
              {Object.entries(meta)
                .slice(0, 8)
                .map(([k, v]) => (
                  <Row
                    key={k}
                    label={k.replaceAll("_", " ")}
                    value={typeof v === "object" ? JSON.stringify(v) : String(v)}
                    mono
                  />
                ))}
            </Section>
          )}

          {/* Split */}
          {Object.keys(split).length > 0 && (
            <Section title="Split de recebimento">
              <pre className="text-[11px] bg-muted/40 rounded p-2 overflow-auto max-h-40 leading-snug">
                {JSON.stringify(split, null, 2)}
              </pre>
            </Section>
          )}

          {/* Timeline */}
          <Section title="Timeline">
            <ol className="space-y-2">
              {events.map((ev, i) => (
                <li key={i} className="flex items-start gap-2 text-xs">
                  <span
                    className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                      ev.tone === "success"
                        ? "bg-green-500"
                        : ev.tone === "destructive"
                        ? "bg-destructive"
                        : "bg-muted-foreground"
                    }`}
                  />
                  <div className="flex-1 flex justify-between gap-2">
                    <span>{ev.label}</span>
                    <span className="text-muted-foreground">
                      {format(new Date(ev.at!), "dd/MM HH:mm", { locale: ptBR })}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </Section>

          {/* Actions */}
          <Separator />
          <div className="flex flex-col gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`/admin/orders?id=${tx.order_id}`}>
                <ExternalLink className="h-4 w-4" />
                Abrir pedido
              </Link>
            </Button>
            {canRefund && onRequestRefund && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => onRequestRefund(tx)}
              >
                <RotateCcw className="h-4 w-4" />
                Estornar pagamento
              </Button>
            )}
            {!canRefund && tx.transaction_status === "refunded" && (
              <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                Pagamento já estornado.
              </p>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon?: typeof ShieldCheck;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold flex items-center gap-1.5">
        {Icon && <Icon className="h-3 w-3" />}
        {title}
      </p>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Row({
  label,
  value,
  mono,
  muted,
  bold,
  success,
}: {
  label: string;
  value: string;
  mono?: boolean;
  muted?: boolean;
  bold?: boolean;
  success?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-muted-foreground capitalize shrink-0">{label}</span>
      <span
        className={`text-right break-all ${mono ? "font-mono text-[11px]" : ""} ${
          muted ? "text-muted-foreground" : ""
        } ${bold ? "font-bold text-sm" : ""} ${success ? "text-green-700" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}