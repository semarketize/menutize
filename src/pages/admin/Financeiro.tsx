import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/admin/PageHeader";
import { BalanceCard } from "@/components/admin/financeiro/BalanceCard";
import { RecipientStatusCard } from "@/components/admin/financeiro/RecipientStatusCard";
import { WithdrawDialog } from "@/components/admin/financeiro/WithdrawDialog";
import { TransactionsTable } from "@/components/admin/financeiro/TransactionsTable";
import type { DateRangeFilter } from "@/components/admin/financeiro/TransactionsTable";
import { TransactionDetailDrawer } from "@/components/admin/financeiro/TransactionDetailDrawer";
import { PendingIssuesList } from "@/components/admin/financeiro/PendingIssuesList";
import { MonthlyExtract } from "@/components/admin/financeiro/MonthlyExtract";
import { AutoWithdrawSettings } from "@/components/admin/financeiro/AutoWithdrawSettings";
import { WithdrawalsHistory } from "@/components/admin/financeiro/WithdrawalsHistory";
import { usePagarmeBalance } from "@/hooks/usePagarmeBalance";
import { useRecipientStatus } from "@/hooks/useRecipientStatus";
import { useFinanceRealtime } from "@/hooks/useFinanceRealtime";
import {
  usePaymentTransactions,
  usePendingPaymentOrders,
  type PaymentTransactionRow,
  type TransactionMethodFilter,
  type TransactionStatusFilter,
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
  const { data: recipientStatus } = useRecipientStatus();
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  // Transações
  const [status, setStatus] = useState<TransactionStatusFilter>("all");
  const [method, setMethod] = useState<TransactionMethodFilter>("all");
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ preset: "all" });
  const [page, setPage] = useState(1);

  // Converte o preset/range para ISO inclusivo (início e fim do dia local).
  const { dateFrom, dateTo } = (() => {
    if (dateRange.preset === "all") return { dateFrom: undefined, dateTo: undefined };
    if (dateRange.preset === "custom") {
      return {
        dateFrom: dateRange.from ? `${dateRange.from}T00:00:00` : undefined,
        dateTo: dateRange.to ? `${dateRange.to}T23:59:59` : undefined,
      };
    }
    const days = dateRange.preset === "7d" ? 7 : dateRange.preset === "30d" ? 30 : 90;
    const since = new Date();
    since.setDate(since.getDate() - days);
    since.setHours(0, 0, 0, 0);
    return { dateFrom: since.toISOString(), dateTo: undefined };
  })();

  const txQuery = usePaymentTransactions({ status, method, dateFrom, dateTo, page });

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
              if (recipientStatus && !recipientStatus.canWithdraw) {
                toast.error(
                  "Sua conta ainda não foi aprovada pela Pagar.me. Saques só serão liberados quando o status ficar 'active' (até 72h após o cadastro).",
                );
                return;
              }
              setWithdrawOpen(true);
            }}
          />
          <AutoWithdrawSettings />
          <WithdrawalsHistory />
        </TabsContent>

        <TabsContent value="transacoes">
          <TransactionsTable
            data={txQuery.data}
            isLoading={txQuery.isLoading}
            status={status}
            method={method}
            dateRange={dateRange}
            onStatusChange={(s) => { setStatus(s); setPage(1); }}
            onMethodChange={(m) => { setMethod(m); setPage(1); }}
            onDateRangeChange={(r) => { setDateRange(r); setPage(1); }}
            onPageChange={setPage}
            onSelect={setSelectedTx}
          />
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