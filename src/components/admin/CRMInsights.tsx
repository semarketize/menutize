import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CRMCustomer } from "@/hooks/useCRM";
import { PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, LineChart, Line, Legend, ComposedChart } from "recharts";
import { Users, TrendingUp, Repeat, Crown, AlertTriangle, Clock, Lightbulb, CalendarDays, DollarSign, BarChart3 } from "lucide-react";
import { useMemo } from "react";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))"];
const SEGMENT_COLORS: Record<string, string> = {
  champions: "hsl(142, 71%, 45%)",
  loyal: "hsl(217, 91%, 60%)",
  potential: "hsl(263, 70%, 50%)",
  at_risk: "hsl(45, 93%, 47%)",
  need_attention: "hsl(24, 95%, 53%)",
  hibernating: "hsl(0, 72%, 51%)",
};
const SEGMENT_LABELS: Record<string, string> = {
  champions: "Campeões",
  loyal: "Leais",
  potential: "Promessas",
  at_risk: "Em Risco",
  need_attention: "Atenção",
  hibernating: "Hibernando",
};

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

function calcRFVSegment(customers: CRMCustomer[]) {
  if (customers.length === 0) return [];
  const now = Date.now();
  const recencies = customers.map(c => c.lastOrder ? (now - new Date(c.lastOrder).getTime()) / (1000 * 60 * 60 * 24) : 999);
  const frequencies = customers.map(c => c.totalOrders);
  const values = customers.map(c => c.totalSpent);

  const percentile = (arr: number[], val: number) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = sorted.findIndex(v => v >= val);
    return idx < 0 ? 100 : (idx / sorted.length) * 100;
  };

  return customers.map((c, i) => {
    const rPct = 100 - percentile(recencies, recencies[i]);
    const fPct = percentile(frequencies, frequencies[i]);
    const vPct = percentile(values, values[i]);
    const rScore = rPct >= 66 ? 3 : rPct >= 33 ? 2 : 1;
    const fScore = fPct >= 66 ? 3 : fPct >= 33 ? 2 : 1;
    const vScore = vPct >= 66 ? 3 : vPct >= 33 ? 2 : 1;

    let segment: string;
    const total = rScore + fScore + vScore;
    if (rScore >= 3 && fScore >= 3 && vScore >= 3) segment = "champions";
    else if (fScore >= 3 && vScore >= 2) segment = "loyal";
    else if (rScore >= 3 && vScore >= 2 && fScore <= 2) segment = "potential";
    else if (rScore <= 1 && fScore >= 2 && vScore >= 2) segment = "at_risk";
    else if (total >= 5) segment = "need_attention";
    else segment = "hibernating";

    return { customer: c, segment };
  });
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

  // Customer base evolution (cumulative + new per month)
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
    let cumulative = 0;
    // Count customers who joined BEFORE our window
    const windowStart = months[0].start;
    cumulative = customers.filter(c => new Date(c.firstOrder) < windowStart).length;

    return months.map(m => {
      const novos = customers.filter(c => {
        const first = new Date(c.firstOrder);
        return first >= m.start && first <= m.end;
      }).length;
      cumulative += novos;
      return { month: m.label, novos, total: cumulative };
    });
  }, [customers]);

  // Monthly repurchase rate (% of customers who ordered again within the month)
  const repurchaseData = useMemo(() => {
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
      // Customers who had at least one order before this month AND ordered in this month
      const activeInMonth = customers.filter(c => {
        const first = new Date(c.firstOrder);
        const last = new Date(c.lastOrder);
        return first < m.start && last >= m.start;
      });
      const eligibleBefore = customers.filter(c => new Date(c.firstOrder) < m.start).length;
      const rate = eligibleBefore > 0 ? (activeInMonth.length / eligibleBefore) * 100 : 0;
      return { month: m.label, taxa: Math.round(rate * 10) / 10, recompraram: activeInMonth.length, base: eligibleBefore };
    });
  }, [customers]);

  // Revenue by RFV segment
  const revenueBySegment = useMemo(() => {
    const scored = calcRFVSegment(customers);
    const segMap = new Map<string, { revenue: number; count: number }>();
    for (const s of scored) {
      const curr = segMap.get(s.segment) || { revenue: 0, count: 0 };
      curr.revenue += s.customer.totalSpent;
      curr.count++;
      segMap.set(s.segment, curr);
    }
    const order = ["champions", "loyal", "potential", "need_attention", "at_risk", "hibernating"];
    return order
      .filter(k => segMap.has(k))
      .map(k => ({
        segment: SEGMENT_LABELS[k] || k,
        receita: segMap.get(k)!.revenue,
        clientes: segMap.get(k)!.count,
        fill: SEGMENT_COLORS[k],
      }));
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

  const tooltipStyle = {
    backgroundColor: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
  };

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

      {/* NEW: Customer Base Evolution (cumulative + new) */}
      <Card className="border-border/40">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" /> Evolução da Base de Clientes
          </CardTitle>
          <p className="text-[11px] text-muted-foreground">Total acumulado e novos clientes por mês</p>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={evolutionData}>
              <defs>
                <linearGradient id="crmGradTotal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
              <XAxis dataKey="month" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis yAxisId="left" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area yAxisId="left" type="monotone" dataKey="total" name="Total Acumulado" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#crmGradTotal)" />
              <Bar yAxisId="right" dataKey="novos" name="Novos no Mês" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} barSize={24} />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        {/* NEW: Monthly Repurchase Rate */}
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Repeat className="h-4 w-4 text-emerald-600" /> Taxa de Recompra Mensal
            </CardTitle>
            <p className="text-[11px] text-muted-foreground">% de clientes existentes que voltaram a comprar</p>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={repurchaseData}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                <XAxis dataKey="month" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickFormatter={v => `${v}%`} domain={[0, 'auto']} />
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number, name: string) => {
                  if (name === "taxa") return [`${v}%`, "Taxa de Recompra"];
                  return [v, name];
                }} />
                <Line type="monotone" dataKey="taxa" name="taxa" stroke="hsl(142, 71%, 45%)" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(142, 71%, 45%)" }} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* NEW: Revenue by RFV Segment */}
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-amber-600" /> Receita por Segmento RFV
            </CardTitle>
            <p className="text-[11px] text-muted-foreground">Distribuição do faturamento total por perfil de cliente</p>
          </CardHeader>
          <CardContent>
            {revenueBySegment.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={revenueBySegment} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                  <XAxis type="number" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickFormatter={v => formatCurrency(v)} />
                  <YAxis type="category" dataKey="segment" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} width={75} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [formatCurrency(v), "Receita"]} />
                  <Bar dataKey="receita" radius={[0, 4, 4, 0]}>
                    {revenueBySegment.map((entry, i) => (
                      <Cell key={i} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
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
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v.toFixed(1)}%`, "Retenção"]} />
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

        {/* Top 10 */}
        <Card className="border-border/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Crown className="h-4 w-4 text-amber-500" /> Top 10 por Valor Gasto
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-[200px] overflow-y-auto">
              {top10.map((c, i) => (
                <div key={c.phone} className="flex items-center gap-3 text-sm">
                  <span className="text-muted-foreground font-mono w-5 text-right">{i + 1}.</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{c.name}</p>
                    <p className="text-[10px] text-muted-foreground">{c.totalOrders} pedidos</p>
                  </div>
                  <span className="font-semibold tabular-nums">{formatCurrency(c.totalSpent)}</span>
                </div>
              ))}
            </div>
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
    </div>
  );
}