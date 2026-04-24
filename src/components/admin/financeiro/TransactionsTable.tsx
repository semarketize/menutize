import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Label } from "@/components/ui/label";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Inbox,
  CalendarIcon,
  X,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  fmtBRL,
  getTxVisual,
  PAYMENT_METHOD_LABEL,
} from "./financeiro-utils";
import type {
  PaymentTransactionRow,
  TransactionMethodFilter,
  TransactionStatusFilter,
  TransactionsResult,
} from "@/hooks/usePaymentTransactions";

export type DateRangePreset = "all" | "7d" | "30d" | "90d" | "custom";

export interface DateRangeFilter {
  preset: DateRangePreset;
  /** YYYY-MM-DD inclusive */
  from?: string;
  /** YYYY-MM-DD inclusive */
  to?: string;
}

interface TransactionsTableProps {
  data: TransactionsResult | undefined;
  isLoading: boolean;
  status: TransactionStatusFilter;
  method: TransactionMethodFilter;
  dateRange: DateRangeFilter;
  onStatusChange: (s: TransactionStatusFilter) => void;
  onMethodChange: (m: TransactionMethodFilter) => void;
  onDateRangeChange: (r: DateRangeFilter) => void;
  onSelect: (tx: PaymentTransactionRow) => void;
  onPageChange: (page: number) => void;
}

export function TransactionsTable({
  data,
  isLoading,
  status,
  method,
  dateRange,
  onStatusChange,
  onMethodChange,
  onDateRangeChange,
  onSelect,
  onPageChange,
}: TransactionsTableProps) {
  const rows = data?.rows || [];
  const totalPages = Math.max(1, Math.ceil((data?.total || 0) / (data?.pageSize || 25)));
  const page = data?.page || 1;

  return (
    <Card className="border-border/40">
      <CardContent className="p-4 space-y-4">
        {/* Filters */}
        <div className="flex flex-wrap gap-2">
          <Select value={status} onValueChange={(v) => onStatusChange(v as TransactionStatusFilter)}>
            <SelectTrigger className="w-[180px] h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              <SelectItem value="paid">Pago</SelectItem>
              <SelectItem value="pending">Aguardando</SelectItem>
              <SelectItem value="failed">Recusado</SelectItem>
              <SelectItem value="refunded">Estornado</SelectItem>
              <SelectItem value="chargeback">Chargeback</SelectItem>
              <SelectItem value="cancelled">Cancelado</SelectItem>
            </SelectContent>
          </Select>
          <Select value={method} onValueChange={(v) => onMethodChange(v as TransactionMethodFilter)}>
            <SelectTrigger className="w-[160px] h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os métodos</SelectItem>
              <SelectItem value="pix">PIX</SelectItem>
              <SelectItem value="credit_card">Cartão crédito</SelectItem>
              <SelectItem value="debit_card">Cartão débito</SelectItem>
            </SelectContent>
          </Select>

          <DateRangeControl value={dateRange} onChange={onDateRangeChange} />

          {data && (
            <div className="ml-auto text-xs text-muted-foreground self-center">
              {data.total} transações • Página {page} de {totalPages}
            </div>
          )}
        </div>

        {/* Totals quick view */}
        {data && rows.length > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <Stat label="Bruto (página)" value={fmtBRL(data.totals.gross)} />
            <Stat label="Taxa gateway" value={fmtBRL(data.totals.gatewayFee)} />
            <Stat label="Taxa plataforma" value={fmtBRL(data.totals.platformFee)} />
            <Stat label="Líquido" value={fmtBRL(data.totals.net)} highlight />
          </div>
        )}

        {/* Table */}
        <div className="rounded-md border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <Th>Pedido</Th>
                  <Th>Cliente</Th>
                  <Th>Método</Th>
                  <Th align="right">Bruto</Th>
                  <Th align="right">Taxas</Th>
                  <Th align="right">Líquido</Th>
                  <Th>Status</Th>
                  <Th>Quando</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">
                      <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                      Carregando transações...
                    </td>
                  </tr>
                )}
                {!isLoading && rows.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted-foreground">
                      <Inbox className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">Nenhuma transação encontrada nos filtros atuais.</p>
                    </td>
                  </tr>
                )}
                {!isLoading &&
                  rows.map((tx) => {
                    const visual = getTxVisual(tx.transaction_status);
                    const totalFees =
                      Number(tx.gateway_fee_amount || 0) +
                      Number(tx.platform_fee_amount || 0);
                    return (
                      <tr
                        key={tx.id}
                        className="border-t hover:bg-accent/30 cursor-pointer transition-colors"
                        onClick={() => onSelect(tx)}
                      >
                        <Td>
                          <span className="font-mono font-semibold">
                            #{tx.order?.order_number ?? "—"}
                          </span>
                        </Td>
                        <Td>
                          <div className="min-w-0">
                            <p className="truncate max-w-[160px]">
                              {tx.order?.customer_name || "Cliente"}
                            </p>
                            {tx.order?.customer_phone && (
                              <p className="text-[11px] text-muted-foreground truncate">
                                {tx.order.customer_phone}
                              </p>
                            )}
                          </div>
                        </Td>
                        <Td>
                          <span className="text-xs">
                            {PAYMENT_METHOD_LABEL[tx.payment_method || ""] ||
                              tx.payment_method ||
                              "—"}
                          </span>
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {fmtBRL(tx.amount_gross)}
                        </Td>
                        <Td align="right" className="tabular-nums text-muted-foreground">
                          {fmtBRL(totalFees)}
                        </Td>
                        <Td align="right" className="tabular-nums font-semibold text-green-700">
                          {fmtBRL(tx.amount_net)}
                        </Td>
                        <Td>
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold ${visual.badgeClass}`}
                          >
                            <span className={`inline-block h-1.5 w-1.5 rounded-full mr-1 ${visual.dotClass}`} />
                            {visual.label}
                          </Badge>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted-foreground">
                            {format(new Date(tx.created_at), "dd/MM HH:mm", { locale: ptBR })}
                          </span>
                        </Td>
                        <Td>
                          <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                        </Td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {data && data.total > data.pageSize && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Mostrando {(page - 1) * data.pageSize + 1}–
              {Math.min(page * data.pageSize, data.total)} de {data.total}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => onPageChange(page - 1)}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => onPageChange(page + 1)}
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Th({
  children,
  align = "left",
}: {
  children?: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th className={`px-3 py-2 font-medium ${align === "right" ? "text-right" : "text-left"}`}>
      {children}
    </th>
  );
}

function Td({
  children,
  align = "left",
  className = "",
}: {
  children?: React.ReactNode;
  align?: "left" | "right";
  className?: string;
}) {
  return (
    <td
      className={`px-3 py-2.5 align-middle ${
        align === "right" ? "text-right" : "text-left"
      } ${className}`}
    >
      {children}
    </td>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-md border px-3 py-2 ${
        highlight ? "bg-green-50 border-green-200" : "bg-muted/30 border-border/60"
      }`}
    >
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`text-sm font-bold tabular-nums ${highlight ? "text-green-800" : ""}`}>
        {value}
      </p>
    </div>
  );
}

const PRESET_LABELS: Record<DateRangePreset, string> = {
  all: "Todo o período",
  "7d": "Últimos 7 dias",
  "30d": "Últimos 30 dias",
  "90d": "Últimos 90 dias",
  custom: "Personalizado",
};

function DateRangeControl({
  value,
  onChange,
}: {
  value: DateRangeFilter;
  onChange: (r: DateRangeFilter) => void;
}) {
  const label =
    value.preset === "custom" && value.from && value.to
      ? `${format(new Date(value.from), "dd/MM/yy")} – ${format(new Date(value.to), "dd/MM/yy")}`
      : PRESET_LABELS[value.preset];

  const customFrom = value.from ? new Date(value.from) : undefined;
  const customTo = value.to ? new Date(value.to) : undefined;

  return (
    <div className="flex items-center gap-1">
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="outline" size="sm" className="h-9 gap-2">
            <CalendarIcon className="h-3.5 w-3.5" />
            <span className="text-xs">{label}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3" align="start">
          <div className="grid grid-cols-2 gap-1.5 mb-3">
            {(["all", "7d", "30d", "90d"] as DateRangePreset[]).map((p) => (
              <Button
                key={p}
                variant={value.preset === p ? "default" : "outline"}
                size="sm"
                onClick={() => onChange({ preset: p })}
                className="text-xs h-8 justify-start"
              >
                {PRESET_LABELS[p]}
              </Button>
            ))}
          </div>
          <div className="border-t pt-3 space-y-2">
            <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Personalizado
            </Label>
            <Calendar
              mode="range"
              selected={{ from: customFrom, to: customTo }}
              onSelect={(range) => {
                if (!range?.from) {
                  onChange({ preset: "all" });
                  return;
                }
                const from = format(range.from, "yyyy-MM-dd");
                const to = range.to ? format(range.to, "yyyy-MM-dd") : from;
                onChange({ preset: "custom", from, to });
              }}
              numberOfMonths={1}
              locale={ptBR}
              className="p-0"
            />
          </div>
        </PopoverContent>
      </Popover>
      {value.preset !== "all" && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange({ preset: "all" })}
          className="h-9 w-9 p-0"
          title="Limpar período"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}