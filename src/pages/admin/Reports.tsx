import { useState, useMemo } from "react";
import { format, subDays, startOfMonth } from "date-fns";
import {
  CalendarIcon, DollarSign, ShoppingBag, TrendingUp, TrendingDown, XCircle,
  ArrowUpRight, ArrowDownRight, Minus, Clock, CalendarDays, Lightbulb,
  BarChart3, Receipt, Target, Repeat,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area, LineChart, Line,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useReports } from "@/hooks/useReports";
import { PageHeader } from "@/components/admin/PageHeader";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2, 160 60% 45%))",
  "hsl(var(--chart-3, 30 80% 55%))",
  "hsl(var(--chart-4, 280 65% 60%))",
  "hsl(var(--chart-5, 340 75% 55%))",
];

type Preset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

export default function Reports() {
  const [preset, setPreset] = useState<Preset>("7d");
  const [customStart, setCustomStart] = useState<Date>(subDays(new Date(), 7));
  const [customEnd, setCustomEnd] = useState<Date>(new Date());

  const { startDate, endDate } = useMemo(() => {
    const now = new Date();
    switch (preset) {
      case "today": return { startDate: now, endDate: now };
      case "yesterday": { const y = subDays(now, 1); return { startDate: y, endDate: y }; }
      case "7d": return { startDate: subDays(now, 6), endDate: now };
      case "30d": return { startDate: subDays(now, 29), endDate: now };
      case "month": return { startDate: startOfMonth(now), endDate: now };
      case "custom": return { startDate: customStart, endDate: customEnd };
    }
  }, [preset, customStart, customEnd]);

  const data = useReports(startDate, endDate);
  const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const presets: { key: Preset; label: string }[] = [
    { key: "today", label: "Hoje" },
    { key: "yesterday", label: "Ontem" },
    { key: "7d", label: "7 dias" },
    { key: "30d", label: "30 dias" },
    { key: "month", label: "Mês atual" },
    { key: "custom", label: "Personalizado" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios Financeiros"
        description="Visão completa da operação financeira do seu restaurante"
        icon={<BarChart3 className="h-6 w-6 text-primary" />}
      />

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

      {data.isLoading ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : (
        <>
          {/* KPI Row 1 */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard icon={DollarSign} title="Faturamento Bruto" value={fmt(data.totalRevenue)} delta={data.revenueDelta} color="emerald" />
            <KPICard icon={TrendingUp} title="Ticket Médio" value={fmt(data.avgTicket)} delta={data.ticketDelta} color="blue" />
            <KPICard icon={ShoppingBag} title="Total de Pedidos" value={String(data.totalOrders)} delta={data.ordersDelta} color="violet" />
            <KPICard icon={XCircle} title="Cancelados" value={`${data.cancelledCount} (${data.cancelledRate.toFixed(1)}%)`} color="red" />
          </div>

          {/* KPI Row 2 */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <KPICard icon={Receipt} title="Faturamento Líquido" value={fmt(data.netRevenue)} subtitle={`Taxas: ${fmt(data.totalDeliveryFees)}`} color="emerald" />
            <KPICard icon={Target} title="Taxa de Conversão" value={`${data.conversionRate.toFixed(1)}%`} subtitle="Pedidos concluídos vs total" color="blue" />
            <KPICard
              icon={Repeat}
              title="Melhor Canal"
              value={data.bestChannel ? `${data.bestChannel.label}` : "—"}
              subtitle={data.bestChannel ? `${fmt(data.bestChannel.total)} (${data.bestChannel.percentage.toFixed(0)}%)` : ""}
              color="violet"
            />
            <KPICard icon={CalendarDays} title="Pedidos/Dia" value={data.ordersPerDay.toFixed(1)} subtitle="Média diária" color="amber" />
          </div>

          {/* Insights */}
          {data.insights.length > 0 && (
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-primary" />
                  Insights Automáticos
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.insights.map((insight, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm">
                      <span className="text-primary font-bold">•</span>
                      <span className="text-foreground">{insight}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Charts row 1: Daily evolution + Order type pie */}
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2 border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Evolução Diária</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.dailySales.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.dailySales}>
                      <defs>
                        <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis dataKey="date" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                      <YAxis yAxisId="left" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                        formatter={(value: number, name: string) => [
                          name === "total" ? fmt(value) : value,
                          name === "total" ? "Vendas" : "Pedidos",
                        ]}
                      />
                      <Area yAxisId="left" type="monotone" dataKey="total" stroke="hsl(var(--primary))" fill="url(#gradTotal)" strokeWidth={2} />
                      <Line yAxisId="right" type="monotone" dataKey="count" stroke="hsl(var(--chart-2, 160 60% 45%))" strokeWidth={2} dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart />
                )}
              </CardContent>
            </Card>

            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Por Tipo de Pedido</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.orderTypeBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.orderTypeBreakdown} dataKey="total" nameKey="label" cx="50%" cy="50%" outerRadius={75}
                        label={({ label, percentage }) => `${label} ${percentage.toFixed(0)}%`}
                      >
                        {data.orderTypeBreakdown.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => [fmt(value), "Receita"]} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Charts row 2: Hourly + Channel bars */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="h-4 w-4" /> Análise por Horário
                </CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.hourlyData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                    <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                      formatter={(value: number, name: string) => [
                        name === "count" ? value : fmt(value),
                        name === "count" ? "Pedidos" : "Receita",
                      ]}
                    />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Receita por Canal</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                {data.orderTypeBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.orderTypeBreakdown} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                      <YAxis type="category" dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} width={80} />
                      <Tooltip
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                        formatter={(value: number) => [fmt(value), "Receita"]}
                      />
                      <Bar dataKey="total" fill="hsl(var(--chart-2, 160 60% 45%))" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart />
                )}
              </CardContent>
            </Card>
          </div>

          {/* Weekday table + Payments */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <CalendarDays className="h-4 w-4" /> Resumo por Dia da Semana
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Dia</TableHead>
                      <TableHead className="text-right">Pedidos</TableHead>
                      <TableHead className="text-right">Receita</TableHead>
                      <TableHead className="text-right">Ticket Médio</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.weekdayData.map((w) => (
                      <TableRow key={w.day} className={w.day === data.bestWeekday?.day && w.total > 0 ? "bg-primary/5" : ""}>
                        <TableCell className="font-medium">
                          {w.day}
                          {w.day === data.bestWeekday?.day && w.total > 0 && (
                            <Badge variant="secondary" className="ml-2 text-[10px]">Melhor</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{w.count}</TableCell>
                        <TableCell className="text-right">{fmt(w.total)}</TableCell>
                        <TableCell className="text-right">{fmt(w.avgTicket)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Métodos de Pagamento</CardTitle>
              </CardHeader>
              <CardContent>
                {data.paymentBreakdown.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Método</TableHead>
                        <TableHead className="text-right">Pedidos</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.paymentBreakdown.map((p) => (
                        <TableRow key={p.method}>
                          <TableCell>{p.label}</TableCell>
                          <TableCell className="text-right">{p.count}</TableCell>
                          <TableCell className="text-right">{fmt(p.total)}</TableCell>
                          <TableCell className="text-right">{p.percentage.toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-sm text-muted-foreground">Sem dados no período.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Product tables */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Top 10 Produtos</CardTitle>
              </CardHeader>
              <CardContent>
                {data.productRanking.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>#</TableHead>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Receita</TableHead>
                        <TableHead className="text-right">%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.productRanking.map((p, i) => (
                        <TableRow key={p.name}>
                          <TableCell className="font-medium">{i + 1}</TableCell>
                          <TableCell>{p.name}</TableCell>
                          <TableCell className="text-right">{p.quantity}</TableCell>
                          <TableCell className="text-right">{fmt(p.revenue)}</TableCell>
                          <TableCell className="text-right">{p.revenueShare.toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhum produto vendido no período.</p>
                )}
              </CardContent>
            </Card>

            {data.leastSold.length > 0 && (
              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <TrendingDown className="h-4 w-4 text-destructive" /> Menos Vendidos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Produto</TableHead>
                        <TableHead className="text-right">Qtd</TableHead>
                        <TableHead className="text-right">Receita</TableHead>
                        <TableHead className="text-right">%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.leastSold.map((p) => (
                        <TableRow key={p.name}>
                          <TableCell>{p.name}</TableCell>
                          <TableCell className="text-right">{p.quantity}</TableCell>
                          <TableCell className="text-right">{fmt(p.revenue)}</TableCell>
                          <TableCell className="text-right">{p.revenueShare.toFixed(1)}%</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function KPICard({
  icon: Icon, title, value, delta, subtitle, color,
}: {
  icon: React.ElementType;
  title: string;
  value: string;
  delta?: number | null;
  subtitle?: string;
  color: string;
}) {
  const colorMap: Record<string, { gradient: string; iconBg: string; iconColor: string }> = {
    emerald: { gradient: "from-emerald-500/10 to-emerald-600/5", iconBg: "bg-emerald-500/10", iconColor: "text-emerald-600" },
    blue: { gradient: "from-blue-500/10 to-blue-600/5", iconBg: "bg-blue-500/10", iconColor: "text-blue-600" },
    violet: { gradient: "from-violet-500/10 to-violet-600/5", iconBg: "bg-violet-500/10", iconColor: "text-violet-600" },
    red: { gradient: "from-red-500/10 to-red-600/5", iconBg: "bg-destructive/10", iconColor: "text-destructive" },
    amber: { gradient: "from-amber-500/10 to-amber-600/5", iconBg: "bg-amber-500/10", iconColor: "text-amber-600" },
  };
  const c = colorMap[color] || colorMap.emerald;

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
        <div className="flex items-center gap-2 mt-0.5">
          {delta !== undefined && delta !== null && (
            <span className={cn("text-xs font-medium flex items-center gap-0.5", delta >= 0 ? "text-emerald-600" : "text-destructive")}>
              {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(delta).toFixed(1)}%
            </span>
          )}
          {subtitle && <span className="text-[11px] text-muted-foreground">{subtitle}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyChart() {
  return <div className="flex h-full items-center justify-center text-muted-foreground text-sm">Sem dados no período</div>;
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
