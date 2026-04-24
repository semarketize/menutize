import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowDownToLine, RefreshCw, AlertCircle, CheckCircle2, Clock, XCircle } from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { fmtBRL } from "./financeiro-utils";
import { usePagarmeWithdrawals, type PagarmeWithdrawalRow } from "@/hooks/usePagarmeWithdrawals";
import { useQueryClient } from "@tanstack/react-query";
import { useRestaurant } from "@/hooks/useRestaurant";

const STATUS_VISUAL: Record<
  string,
  { label: string; badgeClass: string; icon: typeof Clock }
> = {
  pending: {
    label: "Em processamento",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    icon: Clock,
  },
  processing: {
    label: "Em processamento",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    icon: Clock,
  },
  transferred: {
    label: "Transferido",
    badgeClass: "bg-green-50 text-green-800 border-green-200",
    icon: CheckCircle2,
  },
  paid: {
    label: "Transferido",
    badgeClass: "bg-green-50 text-green-800 border-green-200",
    icon: CheckCircle2,
  },
  failed: {
    label: "Falhou",
    badgeClass: "bg-destructive/10 text-destructive border-destructive/30",
    icon: XCircle,
  },
  cancelled: {
    label: "Cancelado",
    badgeClass: "bg-muted text-muted-foreground border-border",
    icon: AlertCircle,
  },
};

function getStatusVisual(status: string | null | undefined) {
  if (!status) return STATUS_VISUAL.pending;
  return STATUS_VISUAL[status] || STATUS_VISUAL.pending;
}

function getBankAccountLabel(snapshot: PagarmeWithdrawalRow["bank_account_snapshot"]): string {
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return "—";
  const s = snapshot as Record<string, unknown>;
  const masked = typeof s.bank_account_masked === "string" ? s.bank_account_masked : "";
  const bank = typeof s.bank_name === "string" ? s.bank_name : "";
  if (masked && bank) return `${bank} ${masked}`;
  return masked || bank || "—";
}

export function WithdrawalsHistory() {
  const { restaurant } = useRestaurant();
  const queryClient = useQueryClient();
  const { data: withdrawals, isLoading, isFetching } = usePagarmeWithdrawals(20);

  const handleRefresh = () => {
    if (!restaurant?.id) return;
    queryClient.invalidateQueries({ queryKey: ["pagarme-withdrawals", restaurant.id] });
    queryClient.invalidateQueries({ queryKey: ["pagarme-balance", restaurant.id] });
  };

  return (
    <Card className="border-border/40">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <ArrowDownToLine className="h-4 w-4" />
            Histórico de saques
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Acompanhe o status dos saques solicitados.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Atualizar
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="p-4 space-y-2">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : !withdrawals || withdrawals.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            Nenhum saque solicitado ainda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Solicitado em</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Tarifa</TableHead>
                  <TableHead className="text-right">Líquido</TableHead>
                  <TableHead>Conta destino</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Processado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {withdrawals.map((w) => {
                  const visual = getStatusVisual(w.status);
                  const Icon = visual.icon;
                  const amount = Number(w.amount) || 0;
                  const fee = Number(w.fee) || 0;
                  const net = Math.max(0, amount - fee);
                  return (
                    <TableRow key={w.id}>
                      <TableCell className="text-xs whitespace-nowrap">
                        {format(new Date(w.created_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {fmtBRL(amount)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground text-xs">
                        {fmtBRL(fee)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtBRL(net)}
                      </TableCell>
                      <TableCell className="text-xs font-mono">
                        {getBankAccountLabel(w.bank_account_snapshot)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={`${visual.badgeClass} gap-1`}>
                          <Icon className="h-3 w-3" />
                          {visual.label}
                        </Badge>
                        {w.status === "failed" && w.failure_reason && (
                          <p className="text-[11px] text-destructive mt-1 max-w-[220px]">
                            {w.failure_reason}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                        {w.processed_at
                          ? format(new Date(w.processed_at), "dd/MM HH:mm", { locale: ptBR })
                          : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}