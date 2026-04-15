import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  LineChart,
  Line,
} from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

interface SalesChartsProps {
  orders: any[];
  previousOrders: any[];
  period: string;
}

export function SalesCharts({ orders, previousOrders, period }: SalesChartsProps) {
  // Sales by hour
  const hourlyData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => ({
      hour: `${String(i).padStart(2, "0")}h`,
      vendas: 0,
      total: 0,
    }));
    orders.forEach((o) => {
      const h = new Date(o.created_at).getHours();
      hours[h].vendas++;
      hours[h].total += Number(o.total_amount);
    });
    // Only show hours that have data or are within business range (6-23)
    return hours.filter((h, i) => i >= 6 || h.vendas > 0);
  }, [orders]);

  // Weekly comparison: current vs previous period
  const weeklyData = useMemo(() => {
    const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    const current = Array(7).fill(0);
    const previous = Array(7).fill(0);

    orders.forEach((o) => {
      const day = new Date(o.created_at).getDay();
      current[day] += Number(o.total_amount);
    });
    previousOrders.forEach((o) => {
      const day = new Date(o.created_at).getDay();
      previous[day] += Number(o.total_amount);
    });

    return dayNames.map((name, i) => ({
      dia: name,
      atual: current[i],
      anterior: previous[i],
    }));
  }, [orders, previousOrders]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (!active || !payload?.length) return null;
    return (
      <div className="rounded-lg border bg-background p-2 shadow-sm text-xs">
        <p className="font-medium mb-1">{label}</p>
        {payload.map((p: any, i: number) => (
          <p key={i} style={{ color: p.color }}>
            {p.name}: {typeof p.value === "number" && p.value > 100 ? fmt(p.value) : p.value}
          </p>
        ))}
      </div>
    );
  };

  return (
    <div className="grid md:grid-cols-2 gap-6">
      {/* Hourly sales */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="h-4 w-4" /> Vendas por Hora
          </CardTitle>
        </CardHeader>
        <CardContent>
          {orders.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Sem dados no período</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={hourlyData} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="hour" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="total" name="Faturamento" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Weekly comparison */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4" /> Comparativo Semanal
          </CardTitle>
        </CardHeader>
        <CardContent>
          {orders.length === 0 && previousOrders.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Sem dados no período</p>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={weeklyData} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                <XAxis dataKey="dia" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="atual" name="Período Atual" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="anterior" name="Período Anterior" stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
