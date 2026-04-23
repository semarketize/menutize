import type { Tables } from "@/integrations/supabase/types";

type Order = Tables<"orders">;

export type RefundStage = "processing" | "credited" | "chargeback" | null;

export interface RefundStatusInfo {
  stage: RefundStage;
  label: string;
  description: string;
  tone: "default" | "secondary" | "destructive" | "outline";
  /** Tailwind classes to highlight inline blocks (panel/admin). */
  className: string;
  occurredAt: string | null;
}

/**
 * Deriva o status de reembolso/estorno a partir dos timestamps gravados pelo
 * webhook do Pagar.me. PIX é creditado em até ~60 minutos (consideramos
 * "concluído" após 1h); cartão entra como "processando" até a fatura.
 */
export function getRefundStatus(order: Pick<
  Order,
  "payment_status" | "payment_method" | "payment_refunded_at" | "payment_chargeback_at"
> | null | undefined): RefundStatusInfo | null {
  if (!order) return null;

  if (order.payment_chargeback_at) {
    return {
      stage: "chargeback",
      label: "Chargeback registrado",
      description: "A operadora do cartão abriu uma contestação. Reúna comprovantes e responda no prazo da adquirente.",
      tone: "destructive",
      className: "border-destructive/40 bg-destructive/5 text-destructive",
      occurredAt: order.payment_chargeback_at,
    };
  }

  if (order.payment_refunded_at) {
    const refundedAt = new Date(order.payment_refunded_at).getTime();
    const elapsedMs = Date.now() - refundedAt;
    const isPix = order.payment_method === "pix";
    const pixCredited = isPix && elapsedMs >= 60 * 60 * 1000; // 1h

    if (pixCredited) {
      return {
        stage: "credited",
        label: "Crédito concluído",
        description: "O estorno via PIX foi creditado na conta do cliente.",
        tone: "default",
        className: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200",
        occurredAt: order.payment_refunded_at,
      };
    }

    return {
      stage: "processing",
      label: isPix ? "Estorno PIX em processamento" : "Estorno em processamento",
      description: isPix
        ? "O estorno via PIX cai na conta do cliente em até 60 minutos."
        : "Estornos no cartão aparecem em 1 a 2 faturas (até 90 dias), conforme o ciclo do cartão.",
      tone: "secondary",
      className: "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200",
      occurredAt: order.payment_refunded_at,
    };
  }

  if (order.payment_status === "refunded") {
    return {
      stage: "processing",
      label: "Estorno em processamento",
      description: "O reembolso foi solicitado e está sendo processado pela operadora.",
      tone: "secondary",
      className: "border-amber-300 bg-amber-50 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200",
      occurredAt: null,
    };
  }

  return null;
}