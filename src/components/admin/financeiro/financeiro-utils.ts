import type { Tables } from "@/integrations/supabase/types";

export const fmtBRL = (v: number | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(v) || 0
  );

export const fmtPercent = (ratio: number, fractionDigits = 1) =>
  `${(ratio * 100).toFixed(fractionDigits)}%`;

export type TxStatus = Tables<"payment_transactions">["transaction_status"];

export interface TxStatusVisual {
  label: string;
  // Pares de classes para badge — usando tokens semânticos do design system.
  badgeClass: string;
  dotClass: string;
}

export const TX_STATUS_VISUAL: Record<string, TxStatusVisual> = {
  pending: {
    label: "Aguardando",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  paid: {
    label: "Pago",
    badgeClass: "bg-green-50 text-green-800 border-green-200",
    dotClass: "bg-green-500",
  },
  failed: {
    label: "Recusado",
    badgeClass: "bg-destructive/10 text-destructive border-destructive/30",
    dotClass: "bg-destructive",
  },
  refunded: {
    label: "Estornado",
    badgeClass: "bg-muted text-muted-foreground border-border",
    dotClass: "bg-muted-foreground",
  },
  chargeback: {
    label: "Chargeback",
    badgeClass: "bg-destructive/10 text-destructive border-destructive/30",
    dotClass: "bg-destructive",
  },
  cancelled: {
    label: "Cancelado",
    badgeClass: "bg-muted text-muted-foreground border-border",
    dotClass: "bg-muted-foreground",
  },
};

export function getTxVisual(status: string | null | undefined): TxStatusVisual {
  if (!status) return TX_STATUS_VISUAL.pending;
  return TX_STATUS_VISUAL[status] || TX_STATUS_VISUAL.pending;
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão crédito",
  debit_card: "Cartão débito",
  cash: "Dinheiro",
  other: "Outro",
};

/**
 * Tarifa fixa cobrada pela Pagar.me em saques via TED. Mostrada na confirmação
 * do saque para o lojista evitar surpresas.
 */
export const WITHDRAW_FIXED_FEE_BRL = 3.67;
export const WITHDRAW_MIN_AMOUNT_BRL = 5;