import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Wallet, ArrowRight, RefreshCw } from "lucide-react";
import { usePagarmeBalance } from "@/hooks/usePagarmeBalance";
import { fmtBRL } from "@/components/admin/financeiro/financeiro-utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";

/**
 * Mini-widget para o Dashboard mostrando o saldo Pagar.me. Só aparece quando o
 * restaurante já tem onboarding aprovado (ou seja, faz sentido falar de saldo).
 */
export function DashboardBalanceWidget() {
  const navigate = useNavigate();
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;

  const settingsQuery = useQuery({
    queryKey: ["restaurant-payment-settings-status", restaurantId],
    enabled: !!restaurantId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("restaurant_payment_settings")
        .select("onboarding_status")
        .eq("restaurant_id", restaurantId!)
        .maybeSingle();
      return data?.onboarding_status ?? null;
    },
  });

  const { data: balance, isLoading, isFetching, refetch } = usePagarmeBalance();

  // Só renderiza quando o restaurante está aprovado a receber online.
  if (settingsQuery.isLoading) return null;
  if (settingsQuery.data !== "approved") return null;

  return (
    <Card className="admin-card border-border/40 overflow-hidden relative">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-primary/5 pointer-events-none" />
      <CardContent className="relative p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="admin-stat-icon bg-primary/10">
              <Wallet className="h-4 w-4 text-primary" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium">
                Conta online
              </p>
              <p className="text-[11px] text-muted-foreground">Saldo Pagar.me</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="text-muted-foreground hover:text-foreground transition-colors p-1 -m-1"
            aria-label="Atualizar saldo"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <BalanceItem
            label="Disponível"
            value={balance?.available_amount ?? 0}
            loading={isLoading}
            highlight
          />
          <BalanceItem
            label="A receber"
            value={balance?.waiting_funds_amount ?? 0}
            loading={isLoading}
          />
          <BalanceItem
            label="Em trânsito"
            value={balance?.transferred_amount ?? 0}
            loading={isLoading}
          />
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          {balance?.noRecipient ? (
            <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
              Conclua o onboarding para receber
            </p>
          ) : (
            <span />
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/admin/financeiro")}
            className="h-7 text-xs"
          >
            Abrir conta
            <ArrowRight className="h-3 w-3 ml-1" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function BalanceItem({
  label,
  value,
  loading,
  highlight,
}: {
  label: string;
  value: number;
  loading: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="space-y-0.5">
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground/80">{label}</p>
      {loading ? (
        <Skeleton className="h-5 w-16" />
      ) : (
        <p
          className={`tabular-nums font-bold ${
            highlight ? "text-base text-emerald-600" : "text-sm text-foreground/80"
          }`}
        >
          {fmtBRL(value)}
        </p>
      )}
    </div>
  );
}