import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/admin/PageHeader";
import { BalanceCard } from "@/components/admin/financeiro/BalanceCard";
import { RecipientStatusCard } from "@/components/admin/financeiro/RecipientStatusCard";
import { WithdrawDialog } from "@/components/admin/financeiro/WithdrawDialog";
import { UnifiedMovementsTable } from "@/components/admin/financeiro/UnifiedMovementsTable";
import { TransactionDetailDrawer } from "@/components/admin/financeiro/TransactionDetailDrawer";
import { PendingIssuesList } from "@/components/admin/financeiro/PendingIssuesList";
import { MonthlyExtract } from "@/components/admin/financeiro/MonthlyExtract";
import { AutoWithdrawSettings } from "@/components/admin/financeiro/AutoWithdrawSettings";
import { WithdrawalsHistory } from "@/components/admin/financeiro/WithdrawalsHistory";
import { usePagarmeBalance } from "@/hooks/usePagarmeBalance";
import { useRecipientStatus } from "@/hooks/useRecipientStatus";
import { useFinanceRealtime } from "@/hooks/useFinanceRealtime";
import {
  usePendingPaymentOrders,
  type PaymentTransactionRow,
} from "@/hooks/usePaymentTransactions";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { useRestaurant } from "@/hooks/useRestaurant";

export default function Financeiro() {
  const { restaurant } = useRestaurant();
  const restaurantId = restaurant?.id;
  const queryClient = useQueryClient();

  // Atualiza saldo, transações, pendências, extrato e saques em tempo real
  // conforme o webhook do gateway processa eventos.
  useFinanceRealtime(restaurantId);

  // Saldo
  const { data: balance, isLoading: balanceLoading, isFetching, refetch } = usePagarmeBalance();
  const { data: recipientStatus, refetch: refetchRecipient } = useRecipientStatus();
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  // Drawer
  const [selectedTx, setSelectedTx] = useState<PaymentTransactionRow | null>(null);

  // Pendências
  const pendingQuery = usePendingPaymentOrders();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Conta Online"
        description="Saldo, saques e transações da sua conta de pagamentos online."
      />

      <Tabs defaultValue="saldo" className="space-y-4">
        <TabsList>
          <TabsTrigger value="saldo">Saldo & Saques</TabsTrigger>
          <TabsTrigger value="transacoes">Transações</TabsTrigger>
          <TabsTrigger value="pendencias">
            Pendências
            {pendingQuery.data && pendingQuery.data.length > 0 && (
              <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                {pendingQuery.data.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="extrato">Extrato</TabsTrigger>
        </TabsList>

        <TabsContent value="saldo" className="space-y-4">
          <RecipientStatusCard />
          <BalanceCard
            balance={balance}
            isLoading={balanceLoading}
            isRefreshing={isFetching}
            onRefresh={() => refetch()}
            onWithdraw={() => {
              // Mesmo quando bloqueado abrimos o dialog: ele mostra mensagem
              // explicando o motivo e oferece o botão "Atualizar status".
              setWithdrawOpen(true);
            }}
          />
          <AutoWithdrawSettings />
          <WithdrawalsHistory />
        </TabsContent>

        <TabsContent value="transacoes">
          <UnifiedMovementsTable onSelectTransaction={setSelectedTx} />
        </TabsContent>

        <TabsContent value="pendencias">
          <PendingIssuesList
            orders={pendingQuery.data as never}
            isLoading={pendingQuery.isLoading}
            onWhatsAppRecover={(o) => {
              const phone = (o.customer_phone || "").replace(/\D/g, "");
              if (phone) window.open(`https://wa.me/55${phone}`, "_blank");
            }}
          />
        </TabsContent>

        <TabsContent value="extrato">
          <MonthlyExtract />
        </TabsContent>
      </Tabs>

      <WithdrawDialog
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        availableAmount={balance?.available_amount ?? 0}
        bankAccountMasked={balance?.bank_account_masked}
        canWithdraw={recipientStatus ? recipientStatus.canWithdraw : true}
        pagarmeStatus={recipientStatus?.pagarmeStatus ?? recipientStatus?.status ?? null}
        onSyncStatus={async () => {
          if (!restaurantId) return;
          const { data, error } = await supabase.functions.invoke("pagarme-sync-recipient", {
            body: { restaurant_id: restaurantId },
          });
          if (error) {
            toast.error(
              (data as { error?: string } | null)?.error ||
                error.message ||
                "Falha ao sincronizar status.",
            );
            return;
          }
          const r = data as { became_active?: boolean; pagarme_status?: string };
          if (r?.became_active) {
            toast.success("🎉 Sua conta foi aprovada pela Pagar.me!");
          } else {
            toast.success(`Status atualizado: ${r?.pagarme_status || "ok"}`);
          }
          await Promise.all([
            refetch(),
            refetchRecipient(),
            queryClient.invalidateQueries({ queryKey: ["restaurant-payment-public"] }),
          ]);
        }}
        onConfirm={async (amountBRL) => {
          if (!restaurantId) return;
          const { data, error } = await supabase.functions.invoke("pagarme-withdraw", {
            body: { restaurant_id: restaurantId, amount: amountBRL },
          });
          if (error) {
            const msg =
              (data as { error?: string } | null)?.error ||
              error.message ||
              "Falha ao solicitar saque.";
            toast.error(msg);
            return;
          }
          toast.success("Saque solicitado com sucesso. Acompanhe o status na sua conta.");
          await Promise.all([
            refetch(),
            queryClient.invalidateQueries({ queryKey: ["pagarme-withdrawals", restaurantId] }),
          ]);
        }}
      />

      <TransactionDetailDrawer
        tx={selectedTx}
        open={!!selectedTx}
        onOpenChange={(o) => !o && setSelectedTx(null)}
        onRequestRefund={() =>
          toast.info("Estornos serão habilitados quando a função pagarme-refund estiver ativa.")
        }
      />
    </div>
  );
}