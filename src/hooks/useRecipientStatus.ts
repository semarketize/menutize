import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";

export type RecipientStatusValue =
  | "active"
  | "registration"
  | "affiliation"
  | "refused"
  | "suspended"
  | "blocked"
  | "inactive"
  | "under_review"
  | "pending"
  | null;

export interface RecipientStatusInfo {
  status: RecipientStatusValue;
  pagarmeStatus: string | null;
  canTransact: boolean;
  canWithdraw: boolean;
  transferSchedule: string | null;
  bankAccountMasked: string | null;
  externalRecipientId: string | null;
  lastSyncedAt: string | null;
}

/**
 * Lê o status real do recebedor Pagar.me (ver doc: registration / affiliation /
 * active / refused / suspended / blocked / inactive). `canTransact` indica se
 * pode receber pagamentos; `canWithdraw` se pode sacar (só `active`).
 */
export function useRecipientStatus() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  return useQuery<RecipientStatusInfo | null>({
    queryKey: ["recipient-status", restaurantId],
    enabled: !!restaurantId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("restaurant_payment_recipients")
        .select(
          "recipient_status, recipient_metadata, transfer_schedule, bank_account_masked, external_recipient_id, last_synced_at",
        )
        .eq("restaurant_id", restaurantId!)
        .maybeSingle();

      if (!data) return null;
      const meta = (data.recipient_metadata as Record<string, unknown> | null) || {};
      const status = (data.recipient_status as RecipientStatusValue) || null;
      return {
        status,
        pagarmeStatus: (meta.pagarme_status as string | null) || null,
        canTransact:
          typeof meta.can_transact === "boolean"
            ? (meta.can_transact as boolean)
            : ["active", "registration", "affiliation"].includes(status || ""),
        canWithdraw:
          typeof meta.can_withdraw === "boolean"
            ? (meta.can_withdraw as boolean)
            : status === "active",
        transferSchedule: (data.transfer_schedule as string | null) || null,
        bankAccountMasked: (data.bank_account_masked as string | null) || null,
        externalRecipientId: (data.external_recipient_id as string | null) || null,
        lastSyncedAt: (data.last_synced_at as string | null) || null,
      };
    },
  });
}