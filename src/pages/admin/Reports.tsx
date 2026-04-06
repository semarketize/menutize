import { useState, useMemo } from "react";
import { format, subDays, startOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarIcon, DollarSign, ShoppingBag, TrendingUp, XCircle } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { useReports } from "@/hooks/useReports";
import { PageHeader } from "@/components/admin/PageHeader";

const COLORS = ["hsl(var(--primary))", "hsl(var(--chart-2, 160 60% 45%))", "hsl(var(--chart-3, 30 80% 55%))", "hsl(var(--chart-4, 280 65% 60%))", "hsl(var(--chart-5, 340 75% 55%))"];

type Preset = "today" | "7d" | "30d" | "month" | "custom";

export default function Reports() {
  const [preset, setPreset] = useState<Preset>("7d");
  const [customStart, setCustomStart] = useState<Date>(subDays(new Date(), 7));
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

  const {
    isLoading, totalRevenue, totalOrders, avgTicket, cancelledCount,
    dailySales, orderTypeBreakdown, paymentBreakdown, productRanking,
  } = useReports(startDate, endDate);

  const formatCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  const presets: { key: Preset; label: string }[] = [
    { key: "today", label: "Hoje" },
    { key: "7d", label: "7 dias" },
    { key: "30d", label: "30 dias" },
    { key: "month", label: "Mês atual" },
    { key: "custom", label: "Personalizado" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Relatórios</h1>
        <p className="text-muted-foreground">Acompanhe as vendas e o desempenho do seu restaurante.</p>
      </div>

      {/* Period filter */}
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <Button
            key={p.key}
            variant={preset === p.key ? "default" : "outline"}
            size="sm"
            onClick={() => setPreset(p.key)}
          >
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
            <SummaryCard icon={DollarSign} title="Total em Vendas" value={formatCurrency(totalRevenue)} />
            <SummaryCard icon={TrendingUp} title="Ticket Médio" value={formatCurrency(avgTicket)} />
            <SummaryCard icon={ShoppingBag} title="Total de Pedidos" value={String(totalOrders)} />
            <SummaryCard icon={XCircle} title="Cancelados" value={String(cancelledCount)} />
          </div>

          {/* Charts row */}
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Bar chart - sales by day */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Vendas por Dia</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {dailySales.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailySales}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="date" className="text-xs" tick={{ fill: "hsl(var(--muted-foreground))" }} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))" }} tickFormatter={(v) => `R$${v}`} />
                      <Tooltip
                        formatter={(value: number) => [formatCurrency(value), "Vendas"]}
                        contentStyle={{ backgroundColor: "hsl(var(--background))", border: "1px solid hsl(var(--border))" }}
                      />
                      <Bar dataKey="total" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">Sem dados no período</div>
                )}
              </CardContent>
            </Card>

            {/* Pie chart - order types */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Por Tipo de Pedido</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {orderTypeBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={orderTypeBreakdown}
                        dataKey="count"
                        nameKey="label"
                        cx="50%"
                        cy="50%"
                        outerRadius={80}
                        label={({ label, percent }) => `${label} ${(percent * 100).toFixed(0)}%`}
                      >
                        {orderTypeBreakdown.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number, name: string) => [value, name]} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-muted-foreground">Sem dados</div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Tables row */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Product ranking */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Produtos Mais Vendidos</CardTitle>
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
                          <TableCell className="text-right">{formatCurrency(p.revenue)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="text-sm text-muted-foreground">Nenhum produto vendido no período.</p>
                )}
              </CardContent>
            </Card>

            {/* Payment methods */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Por Método de Pagamento</CardTitle>
              </CardHeader>
              <CardContent>
                {paymentBreakdown.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Método</TableHead>
                        <TableHead className="text-right">Pedidos</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paymentBreakdown.map((p) => (
                        <TableRow key={p.method}>
                          <TableCell>{p.label}</TableCell>
                          <TableCell className="text-right">{p.count}</TableCell>
                          <TableCell className="text-right">{formatCurrency(p.total)}</TableCell>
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
        </>
      )}
    </div>
  );
}

function SummaryCard({ icon: Icon, title, value }: { icon: React.ElementType; title: string; value: string }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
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
        <Calendar
          mode="single"
          selected={date}
          onSelect={onSelect}
          initialFocus
          className="p-3 pointer-events-auto"
        />
      </PopoverContent>
    </Popover>
  );
}
