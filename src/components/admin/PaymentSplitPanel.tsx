import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Split, Building2, CreditCard, AlertCircle } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(v) || 0);

const txStatusLabel: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pendente", cls: "bg-amber-500/10 text-amber-700 border-amber-200" },
  authorized: { label: "Autorizado", cls: "bg-blue-500/10 text-blue-700 border-blue-200" },
  paid: { label: "Pago", cls: "bg-emerald-500/10 text-emerald-700 border-emerald-200" },
  captured: { label: "Capturado", cls: "bg-emerald-500/10 text-emerald-700 border-emerald-200" },
  refunded: { label: "Reembolsado", cls: "bg-violet-500/10 text-violet-700 border-violet-200" },
  cancelled: { label: "Cancelado", cls: "bg-muted text-muted-foreground border-border" },
  failed: { label: "Falhou", cls: "bg-red-500/10 text-red-700 border-red-200" },
  chargeback: { label: "Chargeback", cls: "bg-red-500/10 text-red-700 border-red-200" },
};

const providerLabel: Record<string, string> = {
  pagarme: "Pagar.me",
  mercadopago: "Mercado Pago",
  asaas: "Asaas",
};

interface Props {
  orderId: string;
  paymentSnapshot?: any;
  paymentDetails?: any;
}

export function PaymentSplitPanel({ orderId, paymentSnapshot, paymentDetails }: Props) {
  const { data: tx, isLoading } = useQuery({
    queryKey: ["payment-transaction", orderId],
    enabled: !!orderId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payment_transactions")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error && error.code !== "PGRST116") throw error;
      return data;
    },
    staleTime: 1000 * 30,
  });

  const snapshot = (tx?.split_snapshot as any) || paymentSnapshot || {};
  const splits: any[] = Array.isArray(snapshot?.split) ? snapshot.split : [];
  const applied = snapshot?.applied !== false && splits.length > 0;
  const provider = tx?.provider || paymentDetails?.provider;

  if (isLoading) {
    return (
      <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (!tx && !applied) {
    return (
      <div className="rounded-lg border border-dashed bg-muted/10 p-3 text-xs text-muted-foreground flex items-center gap-2">
        <AlertCircle className="h-3.5 w-3.5" />
        <span>Sem registro de transação online (pagamento offline ou ainda não processado).</span>
      </div>
    );
  }

  const gross = Number(tx?.amount_gross ?? snapshot?.gross_amount ?? 0);
  const net = Number(tx?.amount_net ?? snapshot?.net_to_merchant ?? 0);
  const platformFee = Number(tx?.platform_fee_amount ?? snapshot?.platform_fee ?? 0);
  const gatewayFee = Number(tx?.gateway_fee_amount ?? 0);
  const status = tx?.transaction_status || "pending";
  const stCfg = txStatusLabel[status] || txStatusLabel.pending;

  return (
    <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Split className="h-3.5 w-3.5 text-primary" />
          <span className="text-xs font-semibold">Split de Pagamento</span>
        </div>
        <Badge variant="outline" className={`text-[10px] h-5 ${stCfg.cls}`}>
          {stCfg.label}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded border bg-background p-2">
          <p className="text-[10px] text-muted-foreground">Provedor</p>
          <p className="font-semibold capitalize">{provider ? providerLabel[provider] || provider : "—"}</p>
        </div>
        <div className="rounded border bg-background p-2">
          <p className="text-[10px] text-muted-foreground">Bruto cobrado</p>
          <p className="font-semibold">{fmt(gross)}</p>
        </div>
        <div className="rounded border bg-background p-2">
          <p className="text-[10px] text-muted-foreground">Taxa plataforma</p>
          <p className="font-semibold text-amber-700">{fmt(platformFee)}</p>
        </div>
        <div className="rounded border bg-background p-2">
          <p className="text-[10px] text-muted-foreground">Líquido lojista</p>
          <p className="font-semibold text-emerald-700">{fmt(net)}</p>
        </div>
        {gatewayFee > 0 && (
          <div className="rounded border bg-background p-2 col-span-2">
            <p className="text-[10px] text-muted-foreground">Taxa gateway</p>
            <p className="font-semibold">{fmt(gatewayFee)}</p>
          </div>
        )}
      </div>

      {applied && splits.length > 0 && (
        <div className="space-y-1.5">
          <Separator />
          <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
            Destinatários ({splits.length})
          </p>
          {splits.map((s: any, i: number) => {
            const isMaster = s.role === "master" || s.is_master || s.type === "platform";
            return (
              <div
                key={i}
                className="flex items-center justify-between gap-2 rounded border bg-background p-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isMaster ? (
                    <CreditCard className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  ) : (
                    <Building2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate">
                      {isMaster ? "Marketize (plataforma)" : s.label || "Lojista"}
                    </p>
                    <p className="text-[10px] text-muted-foreground font-mono truncate">
                      {s.recipient_id || s.recipient || "—"}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-semibold">{fmt(Number(s.amount ?? 0) / (s.amount > 1000 ? 100 : 1))}</p>
                  {s.options?.charge_processing_fee !== undefined && (
                    <p className="text-[9px] text-muted-foreground">
                      {s.options.charge_processing_fee ? "paga taxa" : "isento taxa"}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!applied && (
        <div className="flex items-start gap-1.5 text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
          <AlertCircle className="h-3 w-3 mt-0.5 shrink-0" />
          <span>
            Split não aplicado nesta cobrança ({snapshot?.reason || "lojista sem onboarding aprovado ou recipient master ausente"}).
            O valor integral foi creditado na conta master da plataforma.
          </span>
        </div>
      )}

      {tx && (
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground pt-1 border-t">
          {tx.external_charge_id && <span>Charge: {tx.external_charge_id}</span>}
          {tx.external_payment_id && <span>Payment: {tx.external_payment_id}</span>}
          {tx.external_pix_id && <span>PIX: {tx.external_pix_id}</span>}
          {tx.paid_at && <span>Pago: {format(new Date(tx.paid_at), "dd/MM HH:mm", { locale: ptBR })}</span>}
          {tx.failed_at && <span>Falhou: {format(new Date(tx.failed_at), "dd/MM HH:mm", { locale: ptBR })}</span>}
          {tx.refunded_at && <span>Reembolso: {format(new Date(tx.refunded_at), "dd/MM HH:mm", { locale: ptBR })}</span>}
        </div>
      )}
    </div>
  );
}