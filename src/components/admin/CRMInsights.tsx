import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CRMCustomer } from "@/hooks/useCRM";
import { PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar } from "recharts";
import { Users, TrendingUp, Repeat, Crown, AlertTriangle, Clock, Lightbulb } from "lucide-react";
import { useMemo } from "react";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))"];

interface Props {
  customers: CRMCustomer[];
  segments: Record<string, number>;
  recurrenceStats?: {
    avgInterval: number;
    funnel: { label: string; count: number; pct: number }[];
    lostRevenue: number;
    inactiveCount: number;
  } | null;
}

export function CRMInsights({ customers, segments, recurrenceStats }: Props) {
  const returnRate = customers.length > 0
    ? ((customers.filter(c => c.totalOrders > 1).length / customers.length) * 100)
    : 0;

  const avgTicketAll = customers.length > 0
    ? customers.reduce((s, c) => s + c.avgTicket, 0) / customers.length
    : 0;

  const pieData = [
    { name: "Ativos", value: segments.active, color: PIE_COLORS[0] },
    { name: "Novos", value: segments.new, color: PIE_COLORS[1] },
    { name: "Inativos", value: segments.inactive, color: PIE_COLORS[2] },
  ].filter(d => d.value > 0);

  const evolutionData = useMemo(() => {
    const months: { label: string; start: Date; end: Date }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(new Date(), i);
      months.push({
        label: format(startOfMonth(d), "MMM/yy", { locale: ptBR }),
        start: startOfMonth(d),
        end: endOfMonth(d),
      });
    }
    return months.map(m => {
      const count = customers.filter(c => {
        const first = new Date(c.firstOrder);
        return first >= m.start && first <= m.end;
      }).length;
      return { month: m.label, novos: count };
    });
  }, [customers]);

  // Cohort analysis
  const cohortData = useMemo(() => {
    const months: { label: string; start: Date; end: Date }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = subMonths(new Date(), i);
      months.push({
        label: format(startOfMonth(d), "MMM/yy", { locale: ptBR }),
        start: startOfMonth(d),
        end: endOfMonth(d),
      });
    }
    return months.map((cohortMonth, ci) => {
      const cohortCustomers = customers.filter(c => {
        const first = new Date(c.firstOrder);
        return first >= cohortMonth.start && first <= cohortMonth.end;
      });
      const total = cohortCustomers.length;
      const row: any = { cohort: cohortMonth.label, total };
      for (let mi = ci; mi < months.length; mi++) {
        const m = months[mi];
        const retained = cohortCustomers.filter(c => {
          const last = new Date(c.lastOrder);
          return last >= m.start;
        }).length;
        row[`m${mi - ci}`] = total > 0 ? Math.round((retained / total) * 100) : 0;
      }
      return row;
    });
  }, [customers]);

  const top10 = [...customers].sort((a, b) => b.totalSpent - a.totalSpent).slice(0, 10);

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/40">
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Users className="h-4 w-4 text-primary" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total Clientes</span>
            </div>
            <p className="text-2xl font-bold">{segments.all}</p>
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <Repeat className="h-4 w-4 text-emerald-600" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Taxa de Retorno</span>
            </div>
            <p className="text-2xl font-bold">{returnRate.toFixed(1)}%</p>
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                <TrendingUp className="h-4 w-4 text-indigo-600" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Ticket Médio</span>
            </div>
            <p className="text-2xl font-bold">{formatCurrency(avgTicketAll)}</p>
          </CardContent>
        </Card>
        <Card className="border-border/40">
          <CardContent className="pt-4 pb-3 px-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Crown className="h-4 w-4 text-amber-600" />
              </div>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Clientes VIP</span>
            </div>
            <p className="text-2xl font-bold">{segments.vip}</p>
          </CardContent>
        </Card>
      </div>

      {/* Recurrence Diagnostics */}
      {recurrenceStats && (
        <div className="grid md:grid-cols-2 gap-6">
          <Card className="border-border/40">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" /> Diagnóstico de Recorrência
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-lg border">
                <span className="text-sm text-muted-foreground">Intervalo médio entre pedidos</span>
                <span className="text-lg font-bold">{recurrenceStats.avgInterval} dias</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg border border-amber-200 bg-amber-500/5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span className="text-sm text-muted-foreground">Receita em risco (inativos)</span>
                </div>
                <span className="text-lg font-bold text-amber-700">{formatCurrency(recurrenceStats.lostRevenue)}</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {recurrenceStats.inactiveCount} clientes inativos poderiam gerar essa receita se reativados com uma campanha.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/40">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" /> Funil de Retenção
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={recurrenceStats.funnel} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickFormatter={v => `${v}%`} />
                  <YAxis type="category" dataKey="label" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} width={70} />
                  <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} formatter={(v: number) => [`${v.toFixed(1)}%`, "Retenção"]} />
                  <Bar dataKey="pct" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        {/* Status Pie */}
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Distribuição por Status</CardTitle>
          </CardHeader>
          <CardContent>
            {pieData.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados</p>
            ) : (
              <div className="flex items-center gap-4">
                <ResponsiveContainer width={160} height={160}>
                  <PieChart>
                    <Pie data={pieData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="value" strokeWidth={2}>
                      {pieData.map((entry, i) => (
                        <Cell key={i} fill={entry.color} stroke="hsl(var(--background))" />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2">
                  {pieData.map((d, i) => (
                    <div key={i} className="flex items-center gap-2 text-sm">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                      <span className="text-muted-foreground">{d.name}</span>
                      <Badge variant="secondary" className="text-[10px] ml-auto">{d.value}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Evolution Chart */}
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Novos Clientes por Mês</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={160}>
              <AreaChart data={evolutionData}>
                <defs>
                  <linearGradient id="crmGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="novos" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#crmGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Cohort Analysis */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold">Análise de Cohort (Retenção %)</CardTitle>
          </div>
          <p className="text-[11px] text-muted-foreground">Mostra a % de clientes que voltaram nos meses seguintes ao primeiro pedido</p>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th className="text-left p-2 font-medium text-muted-foreground">Cohort</th>
                  <th className="text-center p-2 font-medium text-muted-foreground">Total</th>
                  {[0, 1, 2, 3, 4, 5].map(i => (
                    <th key={i} className="text-center p-2 font-medium text-muted-foreground">M+{i}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohortData.map((row, ri) => (
                  <tr key={ri} className="border-t border-border/30">
                    <td className="p-2 font-medium">{row.cohort}</td>
                    <td className="p-2 text-center">{row.total}</td>
                    {[0, 1, 2, 3, 4, 5].map(i => {
                      const val = row[`m${i}`];
                      if (val === undefined) return <td key={i} className="p-2 text-center text-muted-foreground/30">—</td>;
                      const intensity = val / 100;
                      return (
                        <td key={i} className="p-2 text-center font-medium" style={{
                          backgroundColor: `hsl(var(--primary) / ${intensity * 0.3})`,
                        }}>
                          {val}%
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Top 10 */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-500" /> Top 10 Clientes por Valor Gasto
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {top10.map((c, i) => (
              <div key={c.phone} className="flex items-center gap-3 text-sm">
                <span className="text-muted-foreground font-mono w-5 text-right">{i + 1}.</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{c.name}</p>
                  <p className="text-[10px] text-muted-foreground">{c.totalOrders} pedidos • Ticket médio: {formatCurrency(c.avgTicket)}</p>
                </div>
                <span className="font-semibold tabular-nums">{formatCurrency(c.totalSpent)}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
