import { AlertTriangle, ArrowRight, ChefHat, Clock, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

/**
 * Subset of the order returned by the public `kitchen-orders` function.
 * Mirrors the admin Realtime payload too, so the same component works
 * for both the TV (read-only) and the admin tab (with actions).
 */
export interface KitchenOrder {
  id: string;
  order_number: number;
  status: string;
  order_type: string;
  table_number?: string | null;
  customer_name?: string | null;
  items?: Array<{
    name?: string;
    quantity?: number;
    notes?: string;
    options?: Array<{ name?: string; group?: string } | string>;
  }> | null;
  notes?: string | null;
  scheduled_date?: string | null;
  scheduled_time?: string | null;
  created_at: string;
  cutlery_requested?: boolean | null;
  cutlery_quantity?: number | null;
}

const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
  counter: "Balcão",
};

function getElapsedMinutes(dateStr: string, now: number): number {
  return Math.floor((now - new Date(dateStr).getTime()) / 60000);
}

function formatElapsed(mins: number): string {
  if (mins < 1) return "agora";
  if (mins < 60) return `${mins}min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${m}` : `${h}h`;
}

/**
 * Returns urgency tier based on elapsed time and current status.
 * Used to color the timer and border (green → amber → red, pulsing).
 */
function getUrgency(status: string, mins: number): "ok" | "warn" | "danger" {
  if (status === "preparing") {
    if (mins >= 30) return "danger";
    if (mins >= 20) return "warn";
    return "ok";
  }
  // pending / confirmed
  if (mins >= 20) return "danger";
  if (mins >= 10) return "warn";
  return "ok";
}

interface KitchenOrderCardProps {
  order: KitchenOrder;
  now: number;
  /** "production" → cozinha (mostra itens). "pickup" → balcão (mostra apenas nº + nome). */
  variant: "production" | "pickup";
  /** Quando definido, renderiza um botão grande de avanço de status. */
  actionLabel?: string;
  onAdvance?: () => void;
  isAdvancing?: boolean;
}

export function KitchenOrderCard({
  order,
  now,
  variant,
  actionLabel,
  onAdvance,
  isAdvancing,
}: KitchenOrderCardProps) {
  const elapsed = getElapsedMinutes(order.created_at, now);
  const urgency = getUrgency(order.status, elapsed);

  const borderClass =
    urgency === "danger"
      ? "border-destructive ring-2 ring-destructive/30 animate-pulse"
      : urgency === "warn"
      ? "border-amber-400 ring-1 ring-amber-300/40"
      : "border-border";

  const timerClass =
    urgency === "danger"
      ? "text-destructive"
      : urgency === "warn"
      ? "text-amber-600 dark:text-amber-400"
      : "text-emerald-600 dark:text-emerald-400";

  if (variant === "pickup") {
    // Visão de retirada — grandona, simples, sem itens.
    return (
      <div
        className={cn(
          "rounded-xl bg-card border p-5 flex flex-col items-center justify-center text-center gap-2 shadow-sm",
          "transition-transform",
          borderClass,
        )}
      >
        <span className="text-[11px] uppercase tracking-widest text-muted-foreground">Pedido</span>
        <span className="text-5xl md:text-6xl font-black leading-none tabular-nums">
          #{order.order_number}
        </span>
        {order.customer_name && (
          <span className="text-xl md:text-2xl font-semibold truncate max-w-full">
            {order.customer_name}
          </span>
        )}
        <Badge variant="secondary" className="text-xs mt-1">
          {orderTypeLabels[order.order_type] || order.order_type}
          {order.table_number ? ` · Mesa ${order.table_number}` : ""}
        </Badge>
        {actionLabel && onAdvance && (
          <Button
            size="lg"
            className="w-full mt-2 h-12 text-base"
            disabled={isAdvancing}
            onClick={onAdvance}
          >
            {actionLabel}
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>
    );
  }

  // Production / cozinha
  const items = order.items ?? [];

  return (
    <div className={cn("rounded-xl bg-card border p-4 space-y-3 shadow-sm", borderClass)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col">
          <span className="text-3xl font-black leading-none tabular-nums">#{order.order_number}</span>
          <div className="flex flex-wrap items-center gap-1.5 mt-1">
            <Badge variant="secondary" className="text-[10px]">
              {orderTypeLabels[order.order_type] || order.order_type}
            </Badge>
            {order.table_number && (
              <Badge variant="outline" className="text-[10px]">
                Mesa {order.table_number}
              </Badge>
            )}
            {order.customer_name && (
              <span className="text-xs text-muted-foreground truncate max-w-[140px]">
                {order.customer_name}
              </span>
            )}
          </div>
        </div>
        <span className={cn("flex items-center gap-1 text-sm font-semibold", timerClass)}>
          {urgency === "danger" && <AlertTriangle className="h-4 w-4" />}
          <Clock className="h-3.5 w-3.5" />
          {formatElapsed(elapsed)}
        </span>
      </div>

      {(order.scheduled_date || order.scheduled_time) && (
        <Badge variant="outline" className="text-[10px] border-primary/30 text-primary">
          📅 {order.scheduled_date} {order.scheduled_time || ""}
        </Badge>
      )}

      <div className="border-t pt-2 space-y-1.5">
        {items.length === 0 && (
          <p className="text-xs text-muted-foreground italic">Sem itens registrados.</p>
        )}
        {items.map((item, idx) => (
          <div key={idx} className="text-sm leading-snug">
            <span className="font-bold">{item.quantity ?? 1}x</span>{" "}
            <span>{item.name ?? "Item"}</span>
            {item.options && item.options.length > 0 && (
              <p className="text-xs text-muted-foreground pl-4">
                {item.options
                  .map((o) => (typeof o === "string" ? o : o.name ?? ""))
                  .filter(Boolean)
                  .join(", ")}
              </p>
            )}
            {item.notes && (
              <p className="text-xs text-amber-600 dark:text-amber-400 pl-4 font-medium">
                ⚠ {item.notes}
              </p>
            )}
          </div>
        ))}
      </div>

      {order.notes && (
        <p className="text-xs bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 p-2 rounded font-medium">
          📝 {order.notes}
        </p>
      )}

      {typeof order.cutlery_requested === "boolean" && (
        <p className="text-xs bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 p-2 rounded font-medium flex items-center gap-1.5">
          <UtensilsCrossed className="h-3.5 w-3.5" />
          {order.cutlery_requested
            ? `Talheres: Sim${order.cutlery_quantity ? ` (${order.cutlery_quantity})` : ""}`
            : "Sem talheres"}
        </p>
      )}

      {actionLabel && onAdvance && (
        <Button
          size="lg"
          className="w-full h-11 text-sm font-bold"
          disabled={isAdvancing}
          onClick={onAdvance}
        >
          <ChefHat className="h-4 w-4" />
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
