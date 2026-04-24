import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Clock, ShieldAlert, MessageCircle, Inbox, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { fmtBRL, PAYMENT_METHOD_LABEL } from "./financeiro-utils";

interface PendingOrder {
  id: string;
  order_number: number;
  customer_name: string | null;
  customer_phone: string | null;
  total_amount: number;
  payment_status: string | null;
  payment_method: string | null;
  payment_failed_at: string | null;
  payment_expires_at: string | null;
  payment_chargeback_at: string | null;
  payment_details: unknown;
  created_at: string;
}

interface PendingIssuesListProps {
  orders: PendingOrder[] | undefined;
  isLoading: boolean;
  onWhatsAppRecover?: (order: PendingOrder) => void;
}

function categorize(o: PendingOrder) {
  if (o.payment_chargeback_at) {
    return { key: "chargeback", label: "Chargeback", Icon: ShieldAlert, tone: "destructive" as const };
  }
  if (o.payment_status === "expired") {
    return { key: "expired", label: "PIX expirado", Icon: AlertTriangle, tone: "destructive" as const };
  }
  if (o.payment_status === "failed") {
    const details = (o.payment_details as Record<string, unknown> | null) || {};
    const reason = String(details.acquirer_message || details.refuse_reason || "");
    const isAntifraud = /antifraud|fraude|risco/i.test(reason);
    return {
      key: isAntifraud ? "antifraud" : "bank",
      label: isAntifraud ? "Recusado antifraude" : "Recusado pelo banco",
      Icon: ShieldAlert,
      tone: "destructive" as const,
    };
  }
  return { key: "abandoned", label: "PIX abandonado", Icon: Clock, tone: "warning" as const };
}

export function PendingIssuesList({ orders, isLoading, onWhatsAppRecover }: PendingIssuesListProps) {
  return (
    <Card className="border-border/40">
      <CardContent className="p-4 space-y-3">
        {isLoading && (
          <div className="py-10 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
            Carregando pendências...
          </div>
        )}
        {!isLoading && (!orders || orders.length === 0) && (
          <div className="py-10 text-center text-muted-foreground">
            <Inbox className="h-8 w-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">Nenhum pagamento pendente. Tudo em ordem! 🎉</p>
          </div>
        )}
        {!isLoading &&
          (orders || []).map((o) => {
            const cat = categorize(o);
            const Icon = cat.Icon;
            const details = (o.payment_details as Record<string, unknown> | null) || {};
            const reason = String(details.acquirer_message || details.refuse_reason || "");
            return (
              <div
                key={o.id}
                className={`rounded-lg border p-3 flex items-start gap-3 ${
                  cat.tone === "destructive"
                    ? "border-destructive/30 bg-destructive/5"
                    : "border-amber-200 bg-amber-50/60"
                }`}
              >
                <div
                  className={`shrink-0 inline-flex h-9 w-9 items-center justify-center rounded-full ${
                    cat.tone === "destructive"
                      ? "bg-destructive/10 text-destructive"
                      : "bg-amber-100 text-amber-700"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold">
                      Pedido #{o.order_number}{" "}
                      <span className="font-normal text-muted-foreground">
                        • {o.customer_name || "Cliente"}
                      </span>
                    </p>
                    <Badge variant="outline" className="text-[10px]">{cat.label}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5">
                    <span>{PAYMENT_METHOD_LABEL[o.payment_method || ""] || "—"}</span>
                    <span className="font-semibold text-foreground">{fmtBRL(o.total_amount)}</span>
                    <span>{format(new Date(o.created_at), "dd/MM HH:mm", { locale: ptBR })}</span>
                  </div>
                  {reason && (
                    <p className="text-xs text-destructive/90">Motivo: {reason}</p>
                  )}
                </div>
                {onWhatsAppRecover && o.customer_phone && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onWhatsAppRecover(o)}
                    className="shrink-0"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp
                  </Button>
                )}
              </div>
            );
          })}
      </CardContent>
    </Card>
  );
}