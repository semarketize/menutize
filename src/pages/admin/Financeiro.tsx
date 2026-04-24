import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/admin/PageHeader";
import { BalanceCard } from "@/components/admin/financeiro/BalanceCard";
import { WithdrawDialog } from "@/components/admin/financeiro/WithdrawDialog";
import { TransactionsTable } from "@/components/admin/financeiro/TransactionsTable";
import { TransactionDetailDrawer } from "@/components/admin/financeiro/TransactionDetailDrawer";
import { PendingIssuesList } from "@/components/admin/financeiro/PendingIssuesList";
import { MonthlyExtract } from "@/components/admin/financeiro/MonthlyExtract";
import { AutoWithdrawSettings } from "@/components/admin/financeiro/AutoWithdrawSettings";
import { usePagarmeBalance } from "@/hooks/usePagarmeBalance";
import {
  usePaymentTransactions,
  usePendingPaymentOrders,
  type PaymentTransactionRow,
  type TransactionMethodFilter,
  type TransactionStatusFilter,
} from "@/hooks/usePaymentTransactions";
import { toast } from "sonner";

export default function Financeiro() {
  // Saldo
  const { data: balance, isLoading: balanceLoading, isFetching, refetch } = usePagarmeBalance();
  const [withdrawOpen, setWithdrawOpen] = useState(false);

  // Transações
  const [status, setStatus] = useState<TransactionStatusFilter>("all");
  const [method, setMethod] = useState<TransactionMethodFilter>("all");
  const [page, setPage] = useState(1);
  const txQuery = usePaymentTransactions({ status, method, page });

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
          <BalanceCard
            balance={balance}
            isLoading={balanceLoading}
            isRefreshing={isFetching}
            onRefresh={() => refetch()}
            onWithdraw={() => setWithdrawOpen(true)}
          />
          <AutoWithdrawSettings />
        </TabsContent>

        <TabsContent value="transacoes">
          <TransactionsTable
            data={txQuery.data}
            isLoading={txQuery.isLoading}
            status={status}
            method={method}
            onStatusChange={(s) => { setStatus(s); setPage(1); }}
            onMethodChange={(m) => { setMethod(m); setPage(1); }}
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
        onConfirm={async () => {
          // TODO (fase 2): chamar edge function pagarme-withdraw.
          toast.info("Saques entrarão no ar quando a integração da Pagar.me estiver ativa.");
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