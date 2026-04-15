import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { format, subDays, startOfMonth } from "date-fns";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/admin/PageHeader";
import {
  CalendarIcon, DollarSign, ShoppingBag, TrendingUp,
  ArrowDownCircle, ArrowUpCircle, Users, CreditCard,
} from "lucide-react";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2, 160 60% 45%))",
  "hsl(var(--chart-3, 30 80% 55%))",
  "hsl(var(--chart-4, 280 65% 60%))",
  "hsl(var(--chart-5, 340 75% 55%))",
];

const PAYMENT_LABELS: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão Crédito",
  debit_card: "Cartão Débito",
  cash: "Dinheiro",
  other: "Outro",
};

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

type Preset = "today" | "7d" | "30d" | "month" | "custom";

export default function CashReport() {
  const { restaurant } = useRestaurant();
  const [preset, setPreset] = useState<Preset>("today");
  const [customStart, setCustomStart] = useState<Date>(new Date());
  const [customEnd, setCustomEnd] = useState<Date>(new Date());

  const { startDate, endDate } = useMemo(() => {
    const now = new Date();
    switch (preset) {
      case "today": return { startDate: now, endDate: now };
      case "7d": return { startDate: subDays(now, 6), endDate: now };
      case "30d": return { startDate: subDays(now, 29), endDate: now };
      case "month": return { startDate: startOfMonth(now), endDate: now };
      case "custom": return { startDate: customStart, endDate: customEnd };
    }
  }, [preset, customStart, customEnd]);

  const startStr = format(startDate, "yyyy-MM-dd'T'00:00:00");
  const endStr = format(endDate, "yyyy-MM-dd'T'23:59:59");

  // Counter orders in period
  const { data: counterOrders = [], isLoading: loadingOrders } = useQuery({
    queryKey: ["cash-report-orders", restaurant?.id, startStr, endStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("order_type", "counter" as any)
        .neq("status", "cancelled")
        .gte("created_at", startStr)
        .lte("created_at", endStr)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Cash registers in period
  const { data: registers = [], isLoading: loadingRegisters } = useQuery({
    queryKey: ["cash-report-registers", restaurant?.id, startStr, endStr],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("opened_at", startStr)
        .lte("opened_at", endStr)
        .order("opened_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Movements in period
  const registerIds = registers.map((r) => r.id);
  const { data: movements = [] } = useQuery({
    queryKey: ["cash-report-movements", registerIds],
    queryFn: async () => {
      if (registerIds.length === 0) return [];
      const { data, error } = await supabase
        .from("cash_movements")
        .select("*")
        .in("cash_register_id", registerIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: registerIds.length > 0,
  });

  // Operators
  const { data: operators = [] } = useQuery({
    queryKey: ["cash-report-operators", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("restaurant_operators")
        .select("id, name")
        .eq("restaurant_id", restaurant!.id);
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  const isLoading = loadingOrders || loadingRegisters;

  // Summary
  const totalRevenue = counterOrders.reduce((s, o) => s + Number(o.total_amount), 0);
  const totalSales = counterOrders.length;
  const avgTicket = totalSales > 0 ? totalRevenue / totalSales : 0;

  // Movements summary
  const totalDeposits = movements
    .filter((m) => m.type === "deposit")
    .reduce((s, m) => s + Number(m.amount), 0);
  const totalWithdrawals = movements
    .filter((m) => m.type === "withdrawal")
    .reduce((s, m) => s + Number(m.amount), 0);

  // Payment breakdown
  const paymentMap = new Map<string, { count: number; total: number }>();
  counterOrders.forEach((o) => {
    const method = o.payment_method || "other";
    const entry = paymentMap.get(method) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    paymentMap.set(method, entry);
  });
  const paymentBreakdown = Array.from(paymentMap.entries()).map(([method, v]) => ({
    method,
    label: PAYMENT_LABELS[method] || method,
    count: v.count,
    total: v.total,
  }));

  // Sales by operator (using customer_name which stores operator name)
  const operatorMap = new Map<string, { count: number; total: number }>();
  counterOrders.forEach((o) => {
    const name = o.customer_name || "Desconhecido";
    const entry = operatorMap.get(name) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    operatorMap.set(name, entry);
  });
  const operatorBreakdown = Array.from(operatorMap.entries())
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.total - a.total);

  // Hourly sales
  const hourlyMap = new Map<number, { count: number; total: number }>();
  counterOrders.forEach((o) => {
    const hour = new Date(o.created_at).getHours();
    const entry = hourlyMap.get(hour) || { count: 0, total: 0 };
    entry.count += 1;
    entry.total += Number(o.total_amount);
    hourlyMap.set(hour, entry);
  });
  const hourlySales = Array.from({ length: 24 }, (_, h) => ({
    hour: `${h.toString().padStart(2, "0")}h`,
    total: hourlyMap.get(h)?.total || 0,
    count: hourlyMap.get(h)?.count || 0,
  })).filter((h) => h.count > 0 || (h.total === 0 && counterOrders.length > 0));

  // Product ranking from counter orders
  const prodMap = new Map<string, { quantity: number; revenue: number }>();
  counterOrders.forEach((o) => {
    const items = (o.items as unknown as any[]) || [];
    items.forEach((item: any) => {
      const name = item.name || "Sem nome";
      const entry = prodMap.get(name) || { quantity: 0, revenue: 0 };
      entry.quantity += item.quantity || 1;
      entry.revenue += (item.price || 0) * (item.quantity || 1);
      prodMap.set(name, entry);
    });
  });
  const productRanking = Array.from(prodMap.entries())
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 10);

  const presets: { key: Preset; label: string }[] = [
    { key: "today", label: "Hoje" },
    { key: "7d", label: "7 dias" },
    { key: "30d", label: "30 dias" },
    { key: "month", label: "Mês atual" },
    { key: "custom", label: "Personalizado" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Relatório do Caixa" description="Resumo financeiro de vendas no PDV (balcão)" />

      {/* Period filter */}
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <Button key={p.key} variant={preset === p.key ? "default" : "outline"} size="sm" onClick={() => setPreset(p.key)}>
            {p.label}
          </Button>
        ))}
        {preset === "custom" && (
          <div className="flex items-center gap-2">
            <DatePicker date={customStart} onSelect={(d) => d && setCustomStart(d)} />
            <span className="text-muted-foreground">até</span>
            <DatePicker date={customEnd} onSelect={(d) => d && setCustomEnd(d)} />
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <SummaryCard icon={DollarSign} title="Vendas PDV" value={fmt(totalRevenue)} accent="emerald" />
            <SummaryCard icon={TrendingUp} title="Ticket Médio" value={fmt(avgTicket)} accent="blue" />
            <SummaryCard icon={ShoppingBag} title="Qtd. Vendas" value={String(totalSales)} accent="violet" />
            <SummaryCard
              icon={CreditCard}
              title="Saldo Movimentações"
              value={`${totalDeposits - totalWithdrawals >= 0 ? "+" : ""}${fmt(totalDeposits - totalWithdrawals)}`}
              accent={totalDeposits - totalWithdrawals >= 0 ? "emerald" : "red"}
            />
          </div>

          {/* Hourly chart + Payment pie */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2 border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Vendas por Hora</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {hourlySales.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourlySales}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis dataKey="hour" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                      <Tooltip
                        formatter={(value: number) => [fmt(value), "Vendas"]}
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                      />
                      <Bar dataKey="total" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground text-sm">Sem vendas no período</div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Formas de Pagamento</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {paymentBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentBreakdown}
                        dataKey="total"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label={({ label, percent }) => `${label} ${(percent * 100).toFixed(0)}%`}
                      >
                        {paymentBreakdown.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => [fmt(value)]} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">Sem dados</div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Operator + Payment tables */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* By operator */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Users className="h-4 w-4" />
                  Vendas por Operador
                </CardTitle>
              </CardHeader>
              <CardContent>
                {operatorBreakdown.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Operador</TableHead>
                        <TableHead className="text-right">Vendas</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Ticket Médio</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {operatorBreakdown.map((op) => (
                        <TableRow key={op.name}>
                          <TableCell className="font-medium">{op.name}</TableCell>
                          <TableCell className="text-right">{op.count}</TableCell>
                          <TableCell className="text-right">{fmt(op.total)}</TableCell>
                          <TableCell className="text-right">{fmt(op.count > 0 ? op.total / op.count : 0)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhuma venda no período</p>
                )}
              </CardContent>
            </Card>

            {/* Payment details table */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <CreditCard className="h-4 w-4" />
                  Detalhamento por Pagamento
                </CardTitle>
              </CardHeader>
              <CardContent>
                {paymentBreakdown.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Método</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentBreakdown.map((p) => (
                        <TableRow key={p.method}>
                          <TableCell>{p.label}</TableCell>
                          <TableCell className="text-right">{p.count}</TableCell>
                          <TableCell className="text-right">{fmt(p.total)}</TableCell>
                          <TableCell className="text-right">
                            {totalRevenue > 0 ? ((p.total / totalRevenue) * 100).toFixed(1) : "0"}%
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-sm text-muted-foreground">Sem dados</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Products + Movements */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Product ranking */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Produtos Mais Vendidos (PDV)</CardTitle>
              </CardHeader>
              <CardContent>
                {productRanking.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Receita</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {productRanking.map((p, i) => (
                        <TableRow key={p.name}>
                          <TableCell className="font-medium">{i + 1}</TableCell>
                          <TableCell>{p.name}</TableCell>
                          <TableCell className="text-right">{p.quantity}</TableCell>
                          <TableCell className="text-right">{fmt(p.revenue)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-sm text-muted-foreground">Sem dados</p>
                )}
              </CardContent>
            </Card>

            {/* Movements summary */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Movimentações do Período</CardTitle>
              </CardHeader>
              <CardContent>
                {movements.length > 0 ? (
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <div className="flex items-center gap-1.5">
                        <ArrowDownCircle className="h-4 w-4 text-success" />
                        <span>Suprimentos</span>
                      </div>
                      <span className="font-semibold text-success">+{fmt(totalDeposits)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <div className="flex items-center gap-1.5">
                        <ArrowUpCircle className="h-4 w-4 text-destructive" />
                        <span>Sangrias</span>
                      </div>
                      <span className="font-semibold text-destructive">-{fmt(totalWithdrawals)}</span>
                    </div>
                    <Separator />
                    <div className="flex justify-between text-sm font-bold">
                      <span>Saldo</span>
                      <span className={totalDeposits - totalWithdrawals >= 0 ? "text-success" : "text-destructive"}>
                        {fmt(totalDeposits - totalWithdrawals)}
                      </span>
                    </div>

                    <Separator />
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider pt-1">Detalhamento</p>
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      {movements.map((m) => (
                        <div key={m.id} className="flex items-center justify-between text-sm py-1 border-b last:border-0">
                          <div className="flex items-center gap-1.5">
                            {m.type === "withdrawal" ? (
                              <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" />
                            ) : (
                              <ArrowDownCircle className="h-3.5 w-3.5 text-success" />
                            )}
                            <span className="text-xs">{m.reason || (m.type === "withdrawal" ? "Sangria" : "Suprimento")}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={cn("text-xs font-medium", m.type === "withdrawal" ? "text-destructive" : "text-success")}>
                              {m.type === "withdrawal" ? "-" : "+"}{fmt(Number(m.amount))}
                            </span>
                            <span className="text-[10px] text-muted-foreground">
                              {format(new Date(m.created_at), "dd/MM HH:mm")}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhuma movimentação no período</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Shifts summary */}
          {registers.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Turnos no Período</CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Abertura</TableHead>
                      <TableHead>Fechamento</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Inicial</TableHead>
                      <TableHead className="text-right">Esperado</TableHead>
                      <TableHead className="text-right">Informado</TableHead>
                      <TableHead className="text-right">Diferença</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {registers.map((r) => {
                      const diff = Number(r.closing_amount || 0) - Number(r.expected_closing_amount || 0);
                      const isClosed = r.status === "closed";
                      return (
                        <TableRow key={r.id}>
                          <TableCell className="text-sm">{format(new Date(r.opened_at), "dd/MM HH:mm")}</TableCell>
                          <TableCell className="text-sm">{r.closed_at ? format(new Date(r.closed_at), "dd/MM HH:mm") : "—"}</TableCell>
                          <TableCell>
                            <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full", isClosed ? "bg-muted text-muted-foreground" : "bg-success/10 text-success")}>
                              {isClosed ? "Fechado" : "Aberto"}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">{fmt(Number(r.opening_amount))}</TableCell>
                          <TableCell className="text-right">{isClosed ? fmt(Number(r.expected_closing_amount || 0)) : "—"}</TableCell>
                          <TableCell className="text-right">{isClosed ? fmt(Number(r.closing_amount || 0)) : "—"}</TableCell>
                          <TableCell className={cn("text-right font-medium", !isClosed ? "" : diff < 0 ? "text-destructive" : diff > 0 ? "text-success" : "")}>
                            {isClosed ? `${diff > 0 ? "+" : ""}${fmt(diff)}` : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function SummaryCard({ icon: Icon, title, value, accent }: { icon: React.ElementType; title: string; value: string; accent: string }) {
  const accentMap: Record<string, { gradient: string; iconBg: string; iconColor: string }> = {
    emerald: { gradient: "from-emerald-500/10 to-emerald-600/5", iconBg: "bg-emerald-500/10", iconColor: "text-emerald-600" },
    blue: { gradient: "from-blue-500/10 to-blue-600/5", iconBg: "bg-blue-500/10", iconColor: "text-blue-600" },
    violet: { gradient: "from-violet-500/10 to-violet-600/5", iconBg: "bg-violet-500/10", iconColor: "text-violet-600" },
    red: { gradient: "from-red-500/10 to-red-600/5", iconBg: "bg-destructive/10", iconColor: "text-destructive" },
  };
  const c = accentMap[accent] || accentMap.emerald;
  return (
    <Card className="admin-card border-border/40 overflow-hidden relative">
      <div className={`absolute inset-0 bg-gradient-to-br ${c.gradient} pointer-events-none`} />
      <CardHeader className="relative flex flex-row items-center justify-between space-y-0 pb-1 pt-4 px-4">
        <CardTitle className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{title}</CardTitle>
        <div className={`admin-stat-icon ${c.iconBg}`}>
          <Icon className={`h-4 w-4 ${c.iconColor}`} />
        </div>
      </CardHeader>
      <CardContent className="relative pb-4 px-4">
        <div className="text-xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}

function DatePicker({ date, onSelect }: { date: Date; onSelect: (d: Date | undefined) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn("justify-start text-left font-normal")}>
          <CalendarIcon className="mr-2 h-4 w-4" />
          {format(date, "dd/MM/yyyy")}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={date} onSelect={onSelect} initialFocus className="p-3 pointer-events-auto" />
      </PopoverContent>
    </Popover>
  );
}
