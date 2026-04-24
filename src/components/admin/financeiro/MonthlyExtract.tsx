import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Download, TrendingDown, TrendingUp, AlertCircle } from "lucide-react";
import { fmtBRL } from "./financeiro-utils";
import { useMonthlyExtract, type MonthlyExtractRow } from "@/hooks/usePaymentTransactions";

function formatMonthLabel(yyyymm: string) {
  const [y, m] = yyyymm.split("-").map(Number);
  if (!y || !m) return yyyymm;
  const date = new Date(y, m - 1, 1);
  const label = date.toLocaleDateString("pt-BR", { month: "short", year: "numeric" });
  return label.charAt(0).toUpperCase() + label.slice(1).replace(".", "");
}

function downloadCsv(rows: MonthlyExtractRow[]) {
  const header = ["Mes", "Vendas brutas", "Taxa Pagar.me", "Taxa plataforma", "Estornos", "Liquido recebido"];
  const body = rows.map((r) => [
    formatMonthLabel(r.month),
    r.gross.toFixed(2),
    r.gatewayFee.toFixed(2),
    r.platformFee.toFixed(2),
    r.refunded.toFixed(2),
    r.net.toFixed(2),
  ]);
  const csv = [header, ...body].map((row) => row.join(";")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `extrato-online-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function MonthlyExtract() {
  const { data, isLoading } = useMonthlyExtract(6);

  const totals = (data || []).reduce(
    (acc, r) => {
      acc.gross += r.gross;
      acc.gatewayFee += r.gatewayFee;
      acc.platformFee += r.platformFee;
      acc.refunded += r.refunded;
      acc.net += r.net;
      return acc;
    },
    { gross: 0, gatewayFee: 0, platformFee: 0, refunded: 0, net: 0 },
  );

  return (
    <Card className="border-border/40">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="text-sm font-semibold">Extrato consolidado</CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            DRE simplificado dos últimos 6 meses (vendas online).
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => data && downloadCsv(data)}
          disabled={!data || data.length === 0}
        >
          <Download className="h-3.5 w-3.5 mr-1.5" />
          Exportar CSV
        </Button>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !data || data.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-muted-foreground gap-2">
            <AlertCircle className="h-8 w-8 opacity-40" />
            <p className="text-sm">Sem transações online ainda no período.</p>
            <p className="text-xs">Quando houver pagamentos via PIX ou cartão, eles aparecerão aqui.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mês</TableHead>
                  <TableHead className="text-right">Vendas brutas</TableHead>
                  <TableHead className="text-right">Taxa Pagar.me</TableHead>
                  <TableHead className="text-right">Taxa plataforma</TableHead>
                  <TableHead className="text-right">Estornos</TableHead>
                  <TableHead className="text-right">Líquido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((r) => (
                  <TableRow key={r.month}>
                    <TableCell className="font-medium">{formatMonthLabel(r.month)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtBRL(r.gross)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <TrendingDown className="h-3 w-3" />
                        {fmtBRL(r.gatewayFee)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {fmtBRL(r.platformFee)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-destructive/80">
                      {r.refunded > 0 ? `- ${fmtBRL(r.refunded)}` : fmtBRL(0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums font-semibold text-emerald-600">
                      <span className="inline-flex items-center gap-1">
                        <TrendingUp className="h-3 w-3" />
                        {fmtBRL(r.net)}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-muted/30 font-semibold">
                  <TableCell>Total</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(totals.gross)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(totals.gatewayFee)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(totals.platformFee)}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtBRL(totals.refunded)}</TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-600">{fmtBRL(totals.net)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}