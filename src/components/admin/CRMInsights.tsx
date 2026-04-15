import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CRMCustomer } from "@/hooks/useCRM";
import { PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { Users, TrendingUp, Repeat, Crown } from "lucide-react";
import { useMemo } from "react";
import { format, subMonths, startOfMonth, endOfMonth } from "date-fns";
import { ptBR } from "date-fns/locale";

const formatCurrency = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const PIE_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))"];

interface Props {
  customers: CRMCustomer[];
  segments: Record<string, number>;
}

export function CRMInsights({ customers, segments }: Props) {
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

  // Evolution chart — new unique customers per month (last 6 months)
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

  // Top 10 customers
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
