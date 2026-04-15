import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Separator } from "@/components/ui/separator";
import { Download, DollarSign, CreditCard, Users, TrendingUp, Package } from "lucide-react";
import { SalesCharts } from "@/components/admin/SalesCharts";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

const paymentLabels: Record<string, string> = {
  cash: "Dinheiro",
  pix: "PIX",
  credit_card: "Cartão Crédito",
  debit_card: "Cartão Débito",
  other: "Outro",
};

const PIE_COLORS = ["hsl(var(--primary))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];

function getDateRange(period: string) {
  const now = new Date();
  const start = new Date();
  switch (period) {
    case "today":
      start.setHours(0, 0, 0, 0);
      break;
    case "7d":
      start.setDate(now.getDate() - 7);
      start.setHours(0, 0, 0, 0);
      break;
    case "30d":
      start.setDate(now.getDate() - 30);
      start.setHours(0, 0, 0, 0);
      break;
    case "month":
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      break;
    default:
      start.setHours(0, 0, 0, 0);
  }
  const duration = now.getTime() - start.getTime();
  const prevEnd = new Date(start.getTime());
  const prevStart = new Date(start.getTime() - duration);
  return {
    start: start.toISOString(),
    end: now.toISOString(),
    prevStart: prevStart.toISOString(),
    prevEnd: prevEnd.toISOString(),
  };
}

export default function CashReport() {
  const { restaurant } = useRestaurant();
  const [period, setPeriod] = useState("today");
  const range = useMemo(() => getDateRange(period), [period]);

  // Counter orders in period
  const { data: orders = [] } = useQuery({
    queryKey: ["cash-report-orders", restaurant?.id, range],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("order_type", "counter" as any)
        .gte("created_at", range.start)
        .lte("created_at", range.end)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Previous period orders (for weekly comparison)
  const { data: previousOrders = [] } = useQuery({
    queryKey: ["cash-report-prev-orders", restaurant?.id, range],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("order_type", "counter" as any)
        .gte("created_at", range.prevStart)
        .lte("created_at", range.prevEnd)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Cash registers in period
  const { data: registers = [] } = useQuery({
    queryKey: ["cash-report-registers", restaurant?.id, range],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("opened_at", range.start)
        .lte("opened_at", range.end)
        .order("opened_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Cash movements in period
  const { data: movements = [] } = useQuery({
    queryKey: ["cash-report-movements", restaurant?.id, range],
    queryFn: async () => {
      const registerIds = registers.map((r) => r.id);
      if (registerIds.length === 0) return [];
      const { data, error } = await supabase
        .from("cash_movements")
        .select("*")
        .in("cash_register_id", registerIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: registers.length > 0,
  });

  // Computed stats
  const totalSales = orders.reduce((s, o) => s + Number(o.total_amount), 0);
  const avgTicket = orders.length > 0 ? totalSales / orders.length : 0;
  const deposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
  const withdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);

  // By operator
  const byOperator = useMemo(() => {
    const map: Record<string, { name: string; count: number; total: number }> = {};
    orders.forEach((o) => {
      const name = o.customer_name || "Balcão";
      if (!map[name]) map[name] = { name, count: 0, total: 0 };
      map[name].count++;
      map[name].total += Number(o.total_amount);
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [orders]);

  // By payment method
  const byPayment = useMemo(() => {
    const map: Record<string, { method: string; count: number; total: number }> = {};
    orders.forEach((o) => {
      const details = o.payment_details as { method: string; amount: number }[] | null;
      if (details && Array.isArray(details)) {
        details.forEach((d) => {
          const key = d.method;
          if (!map[key]) map[key] = { method: key, count: 0, total: 0 };
          map[key].count++;
          map[key].total += Number(d.amount);
        });
      } else {
        const key = o.payment_method || "cash";
        if (!map[key]) map[key] = { method: key, count: 0, total: 0 };
        map[key].count++;
        map[key].total += Number(o.total_amount);
      }
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [orders]);

  // Top products
  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; qty: number; total: number }> = {};
    orders.forEach((o) => {
      const items = o.items as any[];
      if (!Array.isArray(items)) return;
      items.forEach((item) => {
        const key = item.product_id || item.name;
        if (!map[key]) map[key] = { name: item.name, qty: 0, total: 0 };
        map[key].qty += item.quantity || 1;
        map[key].total += (item.price || 0) * (item.quantity || 1);
      });
    });
    return Object.values(map).sort((a, b) => b.qty - a.qty).slice(0, 10);
  }, [orders]);

  // CSV Export
  const exportCSV = () => {
    const lines: string[] = [];
    const sep = ";";

    // Header
    lines.push(`Relatório de Caixa - ${restaurant?.name || ""}`);
    lines.push(`Período: ${new Date(range.start).toLocaleDateString("pt-BR")} a ${new Date(range.end).toLocaleDateString("pt-BR")}`);
    lines.push("");

    // Summary
    lines.push("=== RESUMO ===");
    lines.push(`Total de Vendas${sep}${orders.length}`);
    lines.push(`Faturamento${sep}${totalSales.toFixed(2)}`);
    lines.push(`Ticket Médio${sep}${avgTicket.toFixed(2)}`);
    lines.push(`Entradas${sep}${deposits.toFixed(2)}`);
    lines.push(`Saídas${sep}${withdrawals.toFixed(2)}`);
    lines.push("");

    // By operator
    lines.push("=== VENDAS POR OPERADOR ===");
    lines.push(`Operador${sep}Vendas${sep}Total`);
    byOperator.forEach((op) => {
      lines.push(`${op.name}${sep}${op.count}${sep}${op.total.toFixed(2)}`);
    });
    lines.push("");

    // By payment
    lines.push("=== FORMAS DE PAGAMENTO ===");
    lines.push(`Forma${sep}Transações${sep}Total`);
    byPayment.forEach((p) => {
      lines.push(`${paymentLabels[p.method] || p.method}${sep}${p.count}${sep}${p.total.toFixed(2)}`);
    });
    lines.push("");

    // Top products
    lines.push("=== PRODUTOS MAIS VENDIDOS ===");
    lines.push(`Produto${sep}Qtd${sep}Total`);
    topProducts.forEach((p) => {
      lines.push(`${p.name}${sep}${p.qty}${sep}${p.total.toFixed(2)}`);
    });
    lines.push("");

    // Movements
    lines.push("=== MOVIMENTAÇÕES ===");
    lines.push(`Data${sep}Tipo${sep}Valor${sep}Motivo`);
    movements.forEach((m) => {
      lines.push(`${fmtDate(m.created_at)}${sep}${m.type === "deposit" ? "Entrada" : "Saída"}${sep}${Number(m.amount).toFixed(2)}${sep}${m.reason || ""}`);
    });
    lines.push("");

    // Shifts
    lines.push("=== TURNOS ===");
    lines.push(`Abertura${sep}Fechamento${sep}Valor Abertura${sep}Valor Esperado${sep}Valor Fechamento${sep}Diferença${sep}Status`);
    registers.forEach((r) => {
      const expected = Number(r.expected_closing_amount || 0);
      const closing = Number(r.closing_amount || 0);
      const diff = r.status === "closed" ? closing - expected : 0;
      lines.push(`${fmtDate(r.opened_at)}${sep}${r.closed_at ? fmtDate(r.closed_at) : "-"}${sep}${Number(r.opening_amount).toFixed(2)}${sep}${expected.toFixed(2)}${sep}${r.status === "closed" ? closing.toFixed(2) : "-"}${sep}${r.status === "closed" ? diff.toFixed(2) : "-"}${sep}${r.status === "closed" ? "Fechado" : "Aberto"}`);
    });

    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `relatorio-caixa-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-2xl font-bold">Relatório de Caixa</h1>
        <div className="flex items-center gap-3">
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Hoje</SelectItem>
              <SelectItem value="7d">Últimos 7 dias</SelectItem>
              <SelectItem value="30d">Últimos 30 dias</SelectItem>
              <SelectItem value="month">Mês atual</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={exportCSV} variant="outline" className="gap-2">
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
              <DollarSign className="h-4 w-4" /> Faturamento
            </div>
            <p className="text-2xl font-bold">{fmt(totalSales)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
              <TrendingUp className="h-4 w-4" /> Ticket Médio
            </div>
            <p className="text-2xl font-bold">{fmt(avgTicket)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
              <Package className="h-4 w-4" /> Vendas
            </div>
            <p className="text-2xl font-bold">{orders.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
              <CreditCard className="h-4 w-4" /> Movimentações
            </div>
            <p className="text-xl font-bold text-success">+{fmt(deposits)}</p>
            <p className="text-sm text-destructive">-{fmt(withdrawals)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <SalesCharts orders={orders} previousOrders={previousOrders} period={period} />

      <div className="grid md:grid-cols-2 gap-6">
        {/* By operator */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4" /> Vendas por Operador
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Operador</TableHead>
                  <TableHead className="text-center">Vendas</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byOperator.length === 0 && (
                  <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Sem dados</TableCell></TableRow>
                )}
                {byOperator.map((op) => (
                  <TableRow key={op.name}>
                    <TableCell className="font-medium">{op.name}</TableCell>
                    <TableCell className="text-center">{op.count}</TableCell>
                    <TableCell className="text-right">{fmt(op.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* By payment */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CreditCard className="h-4 w-4" /> Formas de Pagamento
            </CardTitle>
          </CardHeader>
          <CardContent>
            {byPayment.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Sem dados</p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <ResponsiveContainer width="50%" height={180}>
                    <PieChart>
                      <Pie data={byPayment.map(p => ({ name: paymentLabels[p.method] || p.method, value: p.total }))} dataKey="value" cx="50%" cy="50%" innerRadius={35} outerRadius={65} paddingAngle={3}>
                        {byPayment.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => fmt(value)}
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px", color: "hsl(var(--foreground))" }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="flex-1 space-y-2">
                    {byPayment.map((p, i) => {
                      const pct = totalSales > 0 ? ((p.total / totalSales) * 100).toFixed(0) : "0";
                      return (
                        <div key={p.method} className="flex items-center gap-2 text-xs">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                          <span className="flex-1 truncate">{paymentLabels[p.method] || p.method}</span>
                          <span className="font-medium">{pct}%</span>
                          <span className="text-muted-foreground">{fmt(p.total)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Top products */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Package className="h-4 w-4" /> Produtos Mais Vendidos
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead className="text-center">Qtd</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {topProducts.length === 0 && (
                <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground">Sem dados</TableCell></TableRow>
              )}
              {topProducts.map((p) => (
                <TableRow key={p.name}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell className="text-center">{p.qty}</TableCell>
                  <TableCell className="text-right">{fmt(p.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Shifts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Turnos</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Abertura</TableHead>
                <TableHead>Fechamento</TableHead>
                <TableHead className="text-right">Abertura (R$)</TableHead>
                <TableHead className="text-right">Esperado</TableHead>
                <TableHead className="text-right">Fechamento (R$)</TableHead>
                <TableHead className="text-right">Diferença</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {registers.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Sem dados</TableCell></TableRow>
              )}
              {registers.map((r) => {
                const expected = Number(r.expected_closing_amount || 0);
                const closing = Number(r.closing_amount || 0);
                const diff = r.status === "closed" ? closing - expected : 0;
                return (
                  <TableRow key={r.id}>
                    <TableCell>{fmtDate(r.opened_at)}</TableCell>
                    <TableCell>{r.closed_at ? fmtDate(r.closed_at) : <span className="text-success text-xs font-medium">Aberto</span>}</TableCell>
                    <TableCell className="text-right">{fmt(Number(r.opening_amount))}</TableCell>
                    <TableCell className="text-right">{fmt(expected)}</TableCell>
                    <TableCell className="text-right">{r.status === "closed" ? fmt(closing) : "-"}</TableCell>
                    <TableCell className={`text-right font-medium ${diff > 0 ? "text-success" : diff < 0 ? "text-destructive" : ""}`}>
                      {r.status === "closed" ? fmt(diff) : "-"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Movements */}
      {movements.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Movimentações (Entradas / Saídas)</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Motivo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{fmtDate(m.created_at)}</TableCell>
                    <TableCell>
                      <span className={`text-xs font-medium ${m.type === "deposit" ? "text-success" : "text-destructive"}`}>
                        {m.type === "deposit" ? "Entrada" : "Saída"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right">{fmt(Number(m.amount))}</TableCell>
                    <TableCell className="text-muted-foreground">{m.reason || "-"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
