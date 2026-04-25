import { useMemo, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
  ArrowDownLeft,
  ArrowUpRight,
  CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Filter,
  Inbox,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { fmtBRL, PAYMENT_METHOD_LABEL } from "./financeiro-utils";
import {
  useUnifiedFinanceMovements,
  type MovementKindFilter,
  type MovementStatusFilter,
  type UnifiedMovement,
} from "@/hooks/useUnifiedFinanceMovements";
import type { PaymentTransactionRow } from "@/hooks/usePaymentTransactions";
import type { DateRangeFilter } from "./TransactionsTable";

const KIND_LABEL: Record<string, string> = {
  sale: "Venda",
  withdrawal: "Saque",
  refund: "Estorno",
  chargeback: "Chargeback",
};

const STATUS_LABEL: Record<string, string> = {
  paid: "Concluído",
  pending: "Aguardando",
  processing: "Em processamento",
  failed: "Falhou",
  refunded: "Estornado",
  chargeback: "Chargeback",
  cancelled: "Cancelado",
};

const STATUS_BADGE: Record<string, string> = {
  paid: "bg-green-50 text-green-800 border-green-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  processing: "bg-amber-50 text-amber-800 border-amber-200",
  failed: "bg-destructive/10 text-destructive border-destructive/30",
  refunded: "bg-muted text-muted-foreground border-border",
  chargeback: "bg-destructive/10 text-destructive border-destructive/30",
  cancelled: "bg-muted text-muted-foreground border-border",
};

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

interface UnifiedMovementsTableProps {
  /** Quando uma venda é clicada, abrimos o drawer existente. */
  onSelectTransaction: (tx: PaymentTransactionRow) => void;
}

function dateRangeToISO(range: DateRangeFilter) {
  if (range.preset === "all") return { dateFrom: undefined, dateTo: undefined };
  if (range.preset === "custom") {
    return {
      dateFrom: range.from ? `${range.from}T00:00:00` : undefined,
      dateTo: range.to ? `${range.to}T23:59:59` : undefined,
    };
  }
  const days = range.preset === "7d" ? 7 : range.preset === "30d" ? 30 : 90;
  const since = new Date();
  since.setDate(since.getDate() - days);
  since.setHours(0, 0, 0, 0);
  return { dateFrom: since.toISOString(), dateTo: undefined };
}

export function UnifiedMovementsTable({ onSelectTransaction }: UnifiedMovementsTableProps) {
  const [kind, setKind] = useState<MovementKindFilter>("all");
  const [status, setStatus] = useState<MovementStatusFilter>("all");
  const [dateRange, setDateRange] = useState<DateRangeFilter>({ preset: "30d" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const { dateFrom, dateTo } = useMemo(() => dateRangeToISO(dateRange), [dateRange]);

  const { data, isLoading, isFetching, refetch } = useUnifiedFinanceMovements({
    kind,
    status,
    dateFrom,
    dateTo,
    page,
    pageSize,
  });

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / pageSize));
  const activeFiltersCount =
    (kind !== "all" ? 1 : 0) +
    (status !== "all" ? 1 : 0) +
    (dateRange.preset !== "30d" ? 1 : 0) +
    (pageSize !== 25 ? 1 : 0);

  const reset = () => {
    setKind("all");
    setStatus("all");
    setDateRange({ preset: "30d" });
    setPageSize(25);
    setPage(1);
  };

  return (
    <Card className="border-border/40">
      <CardContent className="p-4 space-y-4">
        {/* Filtros (accordion colapsado por padrão) */}
        <Accordion type="single" collapsible className="rounded-md border bg-muted/20">
          <AccordionItem value="filters" className="border-none">
            <AccordionTrigger className="px-3 py-2 hover:no-underline">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Filter className="h-3.5 w-3.5" />
                Filtros & período
                {activeFiltersCount > 0 && (
                  <Badge variant="secondary" className="ml-1 h-5 px-1.5 text-[10px]">
                    {activeFiltersCount} ativos
                  </Badge>
                )}
              </div>
            </AccordionTrigger>
            <AccordionContent className="px-3 pb-3 pt-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <FilterField label="Tipo">
                  <Select
                    value={kind}
                    onValueChange={(v) => {
                      setKind(v as MovementKindFilter);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="sale">Vendas (entradas)</SelectItem>
                      <SelectItem value="withdrawal">Saques (TED)</SelectItem>
                      <SelectItem value="refund">Estornos</SelectItem>
                      <SelectItem value="chargeback">Chargebacks</SelectItem>
                    </SelectContent>
                  </Select>
                </FilterField>

                <FilterField label="Status">
                  <Select
                    value={status}
                    onValueChange={(v) => {
                      setStatus(v as MovementStatusFilter);
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Todos</SelectItem>
                      <SelectItem value="paid">Concluídos</SelectItem>
                      <SelectItem value="pending">Aguardando</SelectItem>
                      <SelectItem value="processing">Em processamento</SelectItem>
                      <SelectItem value="failed">Falhou</SelectItem>
                      <SelectItem value="refunded">Estornado</SelectItem>
                      <SelectItem value="chargeback">Chargeback</SelectItem>
                      <SelectItem value="cancelled">Cancelado</SelectItem>
                    </SelectContent>
                  </Select>
                </FilterField>

                <FilterField label="Período">
                  <DateRangeControl
                    value={dateRange}
                    onChange={(r) => {
                      setDateRange(r);
                      setPage(1);
                    }}
                  />
                </FilterField>

                <FilterField label="Itens por página">
                  <Select
                    value={String(pageSize)}
                    onValueChange={(v) => {
                      setPageSize(Number(v));
                      setPage(1);
                    }}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PAGE_SIZE_OPTIONS.map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n} por página
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FilterField>
              </div>

              <div className="flex justify-between items-center mt-3 pt-3 border-t border-border/60">
                <Button variant="ghost" size="sm" onClick={reset} className="h-8 text-xs">
                  <RotateCcw className="h-3 w-3 mr-1" />
                  Limpar filtros
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={isFetching}
                  className="h-8 text-xs"
                >
                  <RefreshCw className={cn("h-3 w-3 mr-1", isFetching && "animate-spin")} />
                  Atualizar
                </Button>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        {/* Resumo do período filtrado */}
        {data && data.total > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <Stat label="Entradas (concluídas)" value={fmtBRL(data.totals.inflow)} tone="positive" />
            <Stat label="Saídas (concluídas)" value={fmtBRL(data.totals.outflow)} tone="negative" />
            <Stat label="Tarifas no período" value={fmtBRL(data.totals.fees)} />
            <Stat label="Saldo líquido" value={fmtBRL(data.totals.net)} tone={data.totals.net >= 0 ? "positive" : "negative"} highlight />
          </div>
        )}

        {/* Tabela */}
        <div className="rounded-md border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <Th>Data</Th>
                  <Th>Tipo</Th>
                  <Th>Referência</Th>
                  <Th align="right">Valor</Th>
                  <Th align="right">Tarifa</Th>
                  <Th align="right">Líquido</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-muted-foreground">
                      <Loader2 className="h-5 w-5 animate-spin inline mr-2" />
                      Carregando movimentações...
                    </td>
                  </tr>
                )}
                {!isLoading && (data?.rows.length ?? 0) === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-muted-foreground">
                      <Inbox className="h-8 w-8 mx-auto mb-2 opacity-40" />
                      <p className="text-sm">Nenhuma movimentação encontrada para os filtros aplicados.</p>
                    </td>
                  </tr>
                )}
                {!isLoading &&
                  data?.rows.map((m) => {
                    const isClickable = m.kind === "sale" || m.kind === "refund" || m.kind === "chargeback";
                    return (
                      <tr
                        key={m.id}
                        className={cn(
                          "border-t transition-colors",
                          isClickable && "hover:bg-accent/30 cursor-pointer"
                        )}
                        onClick={() => {
                          if (isClickable) onSelectTransaction(m.raw as PaymentTransactionRow);
                        }}
                      >
                        <Td>
                          <span className="text-xs whitespace-nowrap">
                            {format(new Date(m.occurred_at), "dd/MM/yy HH:mm", { locale: ptBR })}
                          </span>
                        </Td>
                        <Td>
                          <KindCell movement={m} />
                        </Td>
                        <Td>
                          <ReferenceCell movement={m} />
                        </Td>
                        <Td align="right" className="tabular-nums font-semibold">
                          <span
                            className={cn(
                              m.direction === "in" ? "text-green-700" : "text-foreground"
                            )}
                          >
                            {m.direction === "in" ? "+ " : "- "}
                            {fmtBRL(m.amount)}
                          </span>
                        </Td>
                        <Td align="right" className="tabular-nums text-muted-foreground text-xs">
                          {m.fee > 0 ? fmtBRL(m.fee) : "—"}
                        </Td>
                        <Td align="right" className="tabular-nums">
                          {fmtBRL(m.net)}
                        </Td>
                        <Td>
                          <Badge
                            variant="outline"
                            className={cn("text-[10px] font-semibold", STATUS_BADGE[m.status] ?? STATUS_BADGE.pending)}
                          >
                            {STATUS_LABEL[m.status] ?? m.status}
                          </Badge>
                        </Td>
                        <Td>
                          {isClickable && (
                            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                        </Td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Paginação */}
        {data && data.total > pageSize && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              Mostrando {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, data.total)} de {data.total}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="px-2 tabular-nums">
                {page} / {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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

function FilterField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function KindCell({ movement }: { movement: UnifiedMovement }) {
  const Icon = movement.direction === "in" ? ArrowDownLeft : ArrowUpRight;
  const toneClass = movement.direction === "in" ? "text-green-700" : "text-muted-foreground";
  return (
    <div className="flex items-center gap-1.5">
      <span className={cn("inline-flex h-6 w-6 items-center justify-center rounded-full border", toneClass)}>
        <Icon className="h-3 w-3" />
      </span>
      <span className="text-xs font-medium">{KIND_LABEL[movement.kind]}</span>
    </div>
  );
}

function ReferenceCell({ movement }: { movement: UnifiedMovement }) {
  if (movement.kind === "withdrawal") {
    return (
      <div className="min-w-0">
        <p className="text-xs font-medium">Saque via TED</p>
        <p className="text-[11px] text-muted-foreground font-mono truncate max-w-[200px]">
          {movement.reference}
        </p>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      <p className="text-xs">
        {movement.order_number ? (
          <span className="font-mono font-semibold">#{movement.order_number}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}{" "}
        {movement.method && (
          <span className="text-muted-foreground">
            • {PAYMENT_METHOD_LABEL[movement.method] ?? movement.method.toUpperCase()}
          </span>
        )}
      </p>
      {movement.customer_name && (
        <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">
          {movement.customer_name}
        </p>
      )}
    </div>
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
    <th className={cn("px-3 py-2 font-medium", align === "right" ? "text-right" : "text-left")}>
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
      className={cn(
        "px-3 py-2.5 align-middle",
        align === "right" ? "text-right" : "text-left",
        className
      )}
    >
      {children}
    </td>
  );
}

function Stat({
  label,
  value,
  tone,
  highlight,
}: {
  label: string;
  value: string;
  tone?: "positive" | "negative";
  highlight?: boolean;
}) {
  const toneClass =
    tone === "positive"
      ? "text-green-800"
      : tone === "negative"
      ? "text-destructive"
      : "";
  return (
    <div
      className={cn(
        "rounded-md border px-3 py-2",
        highlight ? "bg-muted/40 border-border" : "bg-muted/20 border-border/60"
      )}
    >
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn("text-sm font-bold tabular-nums", toneClass)}>{value}</p>
    </div>
  );
}

const PRESET_LABELS: Record<DateRangeFilter["preset"], string> = {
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
          <Button variant="outline" size="sm" className="h-9 gap-2 flex-1 justify-start font-normal">
            <CalendarIcon className="h-3.5 w-3.5" />
            <span className="text-xs">{label}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-3" align="start">
          <div className="grid grid-cols-2 gap-1.5 mb-3">
            {(["all", "7d", "30d", "90d"] as DateRangeFilter["preset"][]).map((p) => (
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
              className="p-0 pointer-events-auto"
            />
          </div>
        </PopoverContent>
      </Popover>
      {value.preset !== "30d" && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onChange({ preset: "30d" })}
          className="h-9 w-9 p-0"
          title="Voltar ao padrão"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
