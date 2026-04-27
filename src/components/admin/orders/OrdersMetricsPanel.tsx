import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ShoppingBag,
  CheckCircle2,
  CreditCard,
  Banknote,
  Clock,
  XCircle,
  Bike,
  ShoppingBasket,
  Utensils,
  Store,
} from "lucide-react";
import type { Tables } from "@/integrations/supabase/types";
import {
  isPaid,
  isPaidOnline,
  isAwaitingPayment,
} from "@/lib/payment-channel";

type Order = Tables<"orders">;

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface MetricCardProps {
  label: string;
  count: number;
  detail?: string;
  icon: React.ReactNode;
  tone?: "default" | "success" | "info" | "warning" | "danger";
}

function MetricCard({ label, count, detail, icon, tone = "default" }: MetricCardProps) {
  const toneClasses: Record<string, string> = {
    default: "border-border/40",
    success: "border-emerald-200 dark:border-emerald-900/40",
    info: "border-blue-200 dark:border-blue-900/40",
    warning: "border-amber-200 dark:border-amber-900/40",
    danger: "border-red-200 dark:border-red-900/40",
  };
  const iconClasses: Record<string, string> = {
    default: "bg-muted text-muted-foreground",
    success: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400",
    info: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400",
    warning: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400",
    danger: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400",
  };

  return (
    <Card className={`p-3 ${toneClasses[tone]}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground font-medium">
            {label}
          </p>
          <p className="text-xl font-bold leading-tight mt-0.5">{count}</p>
          {detail && (
            <p className="text-[11px] text-muted-foreground mt-0.5 truncate" title={detail}>
              {detail}
            </p>
          )}
        </div>
        <span
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${iconClasses[tone]}`}
        >
          {icon}
        </span>
      </div>
    </Card>
  );
}

const typeMeta: Record<string, { label: string; icon: React.ReactNode }> = {
  delivery: { label: "Delivery", icon: <Bike className="h-3 w-3" /> },
  pickup: { label: "Retirada", icon: <ShoppingBasket className="h-3 w-3" /> },
  dine_in: { label: "Mesa", icon: <Utensils className="h-3 w-3" /> },
  counter: { label: "Balcão", icon: <Store className="h-3 w-3" /> },
};

interface OrdersMetricsPanelProps {
  orders: Order[];
  /** Total histórico (toda a vida do restaurante). Quando undefined, não renderiza o chip. */
  lifetimeTotal?: number;
}

/**
 * Painel de métricas do hub Pedidos.
 * Calcula tudo em memória a partir do array de pedidos já filtrado, garantindo
 * que os números refletem exatamente o que o usuário está vendo na tabela/kanban.
 * Inclui pedidos de TODOS os canais (delivery, retirada, mesa, balcão) e
 * desambigua pago online vs offline via helpers de `payment-channel.ts`.
 */
export function OrdersMetricsPanel({ orders, lifetimeTotal }: OrdersMetricsPanelProps) {
  const stats = useMemo(() => {
    let total = 0;
    let totalAmount = 0;
    let paidCount = 0;
    let paidAmount = 0;
    let paidOnlineCount = 0;
    let paidOfflineCount = 0;
    let awaitingCount = 0;
    let cancelledCount = 0;
    let cancelledButPaid = 0;
    const byType: Record<string, number> = {};

    for (const o of orders) {
      total++;
      totalAmount += Number(o.total_amount || 0);

      const paid = isPaid(o);
      if (paid) {
        paidCount++;
        paidAmount += Number(o.total_amount || 0);
        if (isPaidOnline(o)) paidOnlineCount++;
        else paidOfflineCount++;
      }
      if (isAwaitingPayment(o)) awaitingCount++;
      if (o.status === "cancelled") {
        cancelledCount++;
        if (paid) cancelledButPaid++;
      }

      const t = o.order_type || "other";
      byType[t] = (byType[t] || 0) + 1;
    }

    return {
      total,
      totalAmount,
      paidCount,
      paidAmount,
      paidOnlineCount,
      paidOfflineCount,
      awaitingCount,
      cancelledCount,
      cancelledButPaid,
      byType,
    };
  }, [orders]);

  return (
    <div className="space-y-3">
      {/* Linha 1 — métricas principais */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <MetricCard
          label="No período"
          count={stats.total}
          detail={fmt(stats.totalAmount)}
          icon={<ShoppingBag className="h-3.5 w-3.5" />}
          tone="info"
        />
        <MetricCard
          label="Pagos"
          count={stats.paidCount}
          detail={fmt(stats.paidAmount)}
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          tone="success"
        />
        <MetricCard
          label="Pago online"
          count={stats.paidOnlineCount}
          detail="via gateway"
          icon={<CreditCard className="h-3.5 w-3.5" />}
          tone="success"
        />
        <MetricCard
          label="Pago offline"
          count={stats.paidOfflineCount}
          detail="dinheiro/cartão presencial"
          icon={<Banknote className="h-3.5 w-3.5" />}
          tone="success"
        />
        <MetricCard
          label="Aguardando"
          count={stats.awaitingCount}
          detail="PIX/cartão pendente"
          icon={<Clock className="h-3.5 w-3.5" />}
          tone="warning"
        />
        <MetricCard
          label="Cancelados"
          count={stats.cancelledCount}
          detail={
            stats.cancelledButPaid > 0
              ? `${stats.cancelledButPaid} pago${stats.cancelledButPaid > 1 ? "s" : ""} antes — verificar reembolso`
              : undefined
          }
          icon={<XCircle className="h-3.5 w-3.5" />}
          tone={stats.cancelledButPaid > 0 ? "danger" : "default"}
        />
      </div>

      {/* Linha 2 — distribuição por canal + total histórico */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted-foreground">Por canal:</span>
        {(["delivery", "pickup", "dine_in", "counter"] as const).map((t) => {
          const c = stats.byType[t] || 0;
          if (c === 0) return null;
          return (
            <Badge key={t} variant="outline" className="font-normal gap-1">
              {typeMeta[t].icon} {typeMeta[t].label}: <strong>{c}</strong>
            </Badge>
          );
        })}
        {Object.keys(stats.byType).length === 0 && (
          <span className="text-muted-foreground italic">Nenhum pedido no período</span>
        )}
        {typeof lifetimeTotal === "number" && (
          <Badge
            variant="secondary"
            className="ml-auto font-normal"
            title="Total acumulado de pedidos do restaurante (todo o histórico)"
          >
            Total histórico:{" "}
            <strong className="ml-1">{lifetimeTotal.toLocaleString("pt-BR")}</strong>
          </Badge>
        )}
      </div>
    </div>
  );
}