import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { Download, DollarSign, CreditCard, Users, TrendingUp, Package, Store, Truck, UtensilsCrossed, ShoppingBag, CalendarIcon, Plus, ArrowDownCircle, ArrowUpCircle } from "lucide-react";
import { SalesCharts } from "@/components/admin/SalesCharts";
import { CashMovementDialog } from "@/components/pos/CashMovementDialog";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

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

const channelLabels: Record<string, string> = {
  counter: "Balcão",
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
};

const channelIcons: Record<string, React.ReactNode> = {
  counter: <Store className="h-3.5 w-3.5" />,
  delivery: <Truck className="h-3.5 w-3.5" />,
  pickup: <ShoppingBag className="h-3.5 w-3.5" />,
  dine_in: <UtensilsCrossed className="h-3.5 w-3.5" />,
};

const PIE_COLORS = ["hsl(var(--primary))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))", "hsl(var(--chart-5))"];
const CHANNEL_COLORS = ["hsl(var(--chart-1))", "hsl(var(--chart-2))", "hsl(var(--chart-3))", "hsl(var(--chart-4))"];

function getDateRange(period: string) {
  const now = new Date();
  const start = new Date();
  switch (period) {
    case "today":
      start.setHours(0, 0, 0, 0);
      break;
    case "yesterday":
      start.setDate(now.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      const endYest = new Date(start);
      endYest.setHours(23, 59, 59, 999);
      return {
        start: start.toISOString(),
        end: endYest.toISOString(),
        prevStart: new Date(start.getTime() - 86400000).toISOString(),
        prevEnd: start.toISOString(),
      };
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
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [period, setPeriod] = useState("today");
  const [channelFilter, setChannelFilter] = useState("all");
  const [customFrom, setCustomFrom] = useState<Date | undefined>();
  const [customTo, setCustomTo] = useState<Date | undefined>();
  const [showMovement, setShowMovement] = useState(false);

  const range = useMemo(() => {
    if (period === "custom" && customFrom && customTo) {
      const start = new Date(customFrom);
      start.setHours(0, 0, 0, 0);
      const end = new Date(customTo);
      end.setHours(23, 59, 59, 999);
      const duration = end.getTime() - start.getTime();
      return {
        start: start.toISOString(),
        end: end.toISOString(),
        prevStart: new Date(start.getTime() - duration).toISOString(),
        prevEnd: start.toISOString(),
      };
    }
    return getDateRange(period);
  }, [period, customFrom, customTo]);

  // ALL orders in period
  const { data: allOrders = [] } = useQuery({
    queryKey: ["cash-report-orders", restaurant?.id, range],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", range.start)
        .lte("created_at", range.end)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Previous period orders
  const { data: allPreviousOrders = [] } = useQuery({
    queryKey: ["cash-report-prev-orders", restaurant?.id, range],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", range.prevStart)
        .lte("created_at", range.prevEnd)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  // Cash registers in period (including open ones)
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

  // Operator profiles for registers
  const { data: operatorProfiles = [] } = useQuery({
    queryKey: ["cash-report-operator-profiles", registers.map((r) => r.operator_id)],
    queryFn: async () => {
      const operatorIds = [...new Set(registers.map((r) => r.operator_id))];
      if (operatorIds.length === 0) return [];
      const { data, error } = await supabase
        .from("profiles")
        .select("user_id, full_name")
        .in("user_id", operatorIds);
      if (error) throw error;
      return data || [];
    },
    enabled: registers.length > 0,
  });

  const operatorNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    operatorProfiles.forEach((p) => {
      map[p.user_id] = p.full_name || "Sem nome";
    });
    return map;
  }, [operatorProfiles]);

  // Cash movements - query by register IDs (include all registers in period)
  const { data: movements = [] } = useQuery({
    queryKey: ["cash-report-movements", registers.map((r) => r.id)],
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

  // Current open register (for adding movements)
  const { data: openRegister } = useQuery({
    queryKey: ["open_cash_register", restaurant?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("status", "open")
        .maybeSingle();
      return data;
    },
    enabled: !!restaurant?.id,
  });

  // Add movement mutation
  const addMovement = useMutation({
    mutationFn: async ({ type, amount, reason, category }: { type: "withdrawal" | "deposit"; amount: number; reason: string; category?: string }) => {
      if (!openRegister) throw new Error("Nenhum caixa aberto para registrar movimentação");
      const { error } = await supabase.from("cash_movements").insert({
        cash_register_id: openRegister.id,
        type: type as any,
        amount,
        reason,
        category,
        operator_id: user!.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cash_movements"] });
      qc.invalidateQueries({ queryKey: ["cash-report-movements"] });
      toast({ title: "Movimentação registrada!" });
      setShowMovement(false);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Filtered orders by channel
  const orders = useMemo(() => {
    if (channelFilter === "all") return allOrders;
    return allOrders.filter((o) => o.order_type === channelFilter);
  }, [allOrders, channelFilter]);

  const previousOrders = useMemo(() => {
    if (channelFilter === "all") return allPreviousOrders;
    return allPreviousOrders.filter((o) => o.order_type === channelFilter);
  }, [allPreviousOrders, channelFilter]);

  // Active (non-cancelled) orders for financial calculations
  const activeOrders = useMemo(() => orders.filter((o) => o.status !== "cancelled"), [orders]);

  // Computed stats
  const totalSales = activeOrders.reduce((s, o) => s + Number(o.total_amount), 0);
  const avgTicket = activeOrders.length > 0 ? totalSales / activeOrders.length : 0;
  const manualDeposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
  const manualWithdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);

  // Total entries = sales + manual deposits
  const totalEntries = totalSales + manualDeposits;
  const totalExits = manualWithdrawals;

  // Unified flow: merge sales as entries + manual movements
  const unifiedFlow = useMemo(() => {
    type FlowItem = {
      id: string;
      created_at: string;
      type: "sale" | "deposit" | "withdrawal";
      amount: number;
      description: string;
      category: string;
    };

    const items: FlowItem[] = [];

    // Add sales as entries
    activeOrders.forEach((o) => {
      items.push({
        id: o.id,
        created_at: o.created_at,
        type: "sale",
        amount: Number(o.total_amount),
        description: `Venda #${o.order_number} - ${o.customer_name || "Cliente"}`,
        category: channelLabels[o.order_type] || o.order_type,
      });
    });

    // Add manual movements
    movements.forEach((m) => {
      items.push({
        id: m.id,
        created_at: m.created_at,
        type: m.type as "deposit" | "withdrawal",
        amount: Number(m.amount),
        description: m.reason || "—",
        category: (m as any).category || "Manual",
      });
    });

    return items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [activeOrders, movements]);

  // Calculate expected amount per register (real-time for open ones)
  const registerExpected = useMemo(() => {
    const map: Record<string, number> = {};
    registers.forEach((r) => {
      if (r.status === "closed") {
        map[r.id] = Number(r.expected_closing_amount || 0);
      } else {
        // Real-time calc for open registers
        const regMovements = movements.filter((m) => m.cash_register_id === r.id);
        const deps = regMovements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
        const wds = regMovements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);
        // Cash sales during this shift
        const cashSales = activeOrders
          .filter((o) => o.payment_method === "cash" && new Date(o.created_at) >= new Date(r.opened_at))
          .reduce((s, o) => s + Number(o.total_amount), 0);
        map[r.id] = Number(r.opening_amount) + deps - wds + cashSales;
      }
    });
    return map;
  }, [registers, movements, activeOrders]);

  // By channel breakdown
  const byChannel = useMemo(() => {
    const map: Record<string, { channel: string; count: number; total: number }> = {};
    allOrders.filter((o) => o.status !== "cancelled").forEach((o) => {
      const ch = o.order_type;
      if (!map[ch]) map[ch] = { channel: ch, count: 0, total: 0 };
      map[ch].count++;
      map[ch].total += Number(o.total_amount);
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [allOrders]);

  const allTotal = allOrders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + Number(o.total_amount), 0);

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
    activeOrders.forEach((o) => {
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
  }, [activeOrders]);

  // Top products
  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; qty: number; total: number }> = {};
    activeOrders.forEach((o) => {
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
  }, [activeOrders]);

  // CSV Export
  const exportCSV = () => {
    const lines: string[] = [];
    const sep = ";";

    lines.push(`Relatório de Caixa - ${restaurant?.name || ""}`);
    lines.push(`Período: ${new Date(range.start).toLocaleDateString("pt-BR")} a ${new Date(range.end).toLocaleDateString("pt-BR")}`);
    lines.push(`Canal: ${channelFilter === "all" ? "Todos" : channelLabels[channelFilter] || channelFilter}`);
    lines.push("");

    lines.push("=== RESUMO ===");
    lines.push(`Total de Vendas${sep}${activeOrders.length}`);
    lines.push(`Faturamento${sep}${totalSales.toFixed(2)}`);
    lines.push(`Ticket Médio${sep}${avgTicket.toFixed(2)}`);
    lines.push(`Entradas (Vendas + Depósitos)${sep}${totalEntries.toFixed(2)}`);
    lines.push(`Saídas${sep}${totalExits.toFixed(2)}`);
    lines.push("");

    lines.push("=== VENDAS POR CANAL ===");
    lines.push(`Canal${sep}Vendas${sep}Total`);
    byChannel.forEach((ch) => {
      lines.push(`${channelLabels[ch.channel] || ch.channel}${sep}${ch.count}${sep}${ch.total.toFixed(2)}`);
    });
    lines.push("");

    lines.push("=== FORMAS DE PAGAMENTO ===");
    lines.push(`Forma${sep}Transações${sep}Total`);
    byPayment.forEach((p) => {
      lines.push(`${paymentLabels[p.method] || p.method}${sep}${p.count}${sep}${p.total.toFixed(2)}`);
    });
    lines.push("");

    lines.push("=== PRODUTOS MAIS VENDIDOS ===");
    lines.push(`Produto${sep}Qtd${sep}Total`);
    topProducts.forEach((p) => {
      lines.push(`${p.name}${sep}${p.qty}${sep}${p.total.toFixed(2)}`);
    });
    lines.push("");

    lines.push("=== FLUXO DE CAIXA ===");
    lines.push(`Data${sep}Tipo${sep}Valor${sep}Categoria${sep}Descrição`);
    unifiedFlow.forEach((item) => {
      const typeLabel = item.type === "sale" ? "Venda" : item.type === "deposit" ? "Entrada" : "Saída";
      lines.push(`${fmtDate(item.created_at)}${sep}${typeLabel}${sep}${item.amount.toFixed(2)}${sep}${item.category}${sep}${item.description}`);
    });
    lines.push("");

    lines.push("=== TURNOS ===");
    lines.push(`Operador${sep}Abertura${sep}Fechamento${sep}Valor Abertura${sep}Valor Esperado${sep}Valor Fechamento${sep}Diferença${sep}Status`);
    registers.forEach((r) => {
      const expected = registerExpected[r.id] || 0;
      const closing = Number(r.closing_amount || 0);
      const diff = r.status === "closed" ? closing - expected : 0;
      const opName = operatorNameMap[r.operator_id] || "—";
      lines.push(`${opName}${sep}${fmtDate(r.opened_at)}${sep}${r.closed_at ? fmtDate(r.closed_at) : "-"}${sep}${Number(r.opening_amount).toFixed(2)}${sep}${expected.toFixed(2)}${sep}${r.status === "closed" ? closing.toFixed(2) : "-"}${sep}${r.status === "closed" ? diff.toFixed(2) : "-"}${sep}${r.status === "closed" ? "Fechado" : "Aberto"}`);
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
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={period} onValueChange={(v) => { setPeriod(v); if (v !== "custom") { setCustomFrom(undefined); setCustomTo(undefined); } }}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Hoje</SelectItem>
              <SelectItem value="yesterday">Ontem</SelectItem>
              <SelectItem value="7d">Últimos 7 dias</SelectItem>
              <SelectItem value="30d">Últimos 30 dias</SelectItem>
              <SelectItem value="month">Mês atual</SelectItem>
              <SelectItem value="custom">Personalizado</SelectItem>
            </SelectContent>
          </Select>

          {period === "custom" && (
            <div className="flex items-center gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("gap-1.5 text-xs", !customFrom && "text-muted-foreground")}>
                    <CalendarIcon className="h-3.5 w-3.5" />
                    {customFrom ? format(customFrom, "dd/MM/yyyy") : "De"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={customFrom} onSelect={setCustomFrom} locale={ptBR} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
              <span className="text-xs text-muted-foreground">até</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className={cn("gap-1.5 text-xs", !customTo && "text-muted-foreground")}>
                    <CalendarIcon className="h-3.5 w-3.5" />
                    {customTo ? format(customTo, "dd/MM/yyyy") : "Até"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar mode="single" selected={customTo} onSelect={setCustomTo} locale={ptBR} initialFocus className="p-3 pointer-events-auto" />
                </PopoverContent>
              </Popover>
            </div>
          )}

          <Button onClick={() => { if (openRegister) { setShowMovement(true); } else { toast({ title: "Abra o caixa primeiro", description: "É necessário ter um caixa aberto para registrar movimentações.", variant: "destructive" }); } }} variant="outline" className="gap-2">
            <Plus className="h-4 w-4" />
            Movimentação
          </Button>
          <Button onClick={exportCSV} variant="outline" className="gap-2">
            <Download className="h-4 w-4" />
            CSV
          </Button>
        </div>
      </div>

      {/* Channel tabs */}
      <Tabs value={channelFilter} onValueChange={setChannelFilter}>
        <TabsList>
          <TabsTrigger value="all">Todos</TabsTrigger>
          <TabsTrigger value="counter" className="gap-1.5">
            <Store className="h-3.5 w-3.5" /> Balcão
          </TabsTrigger>
          <TabsTrigger value="delivery" className="gap-1.5">
            <Truck className="h-3.5 w-3.5" /> Delivery
          </TabsTrigger>
          <TabsTrigger value="pickup" className="gap-1.5">
            <ShoppingBag className="h-3.5 w-3.5" /> Retirada
          </TabsTrigger>
          <TabsTrigger value="dine_in" className="gap-1.5">
            <UtensilsCrossed className="h-3.5 w-3.5" /> Mesa
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
              <DollarSign className="h-4 w-4" /> Faturamento
            </div>
            <p className="text-2xl font-bold">{fmt(totalSales)}</p>
            <p className="text-xs text-muted-foreground">{activeOrders.length} vendas</p>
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
              <ArrowDownCircle className="h-4 w-4 text-emerald-500" /> Entradas
            </div>
            <p className="text-2xl font-bold text-emerald-600">{fmt(totalEntries)}</p>
            <div className="text-xs text-muted-foreground space-y-0.5 mt-1">
              <p>Vendas: {fmt(totalSales)}</p>
              {manualDeposits > 0 && <p>Depósitos: {fmt(manualDeposits)}</p>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-3">
            <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
              <ArrowUpCircle className="h-4 w-4 text-destructive" /> Saídas
            </div>
            <p className="text-2xl font-bold text-destructive">{fmt(totalExits)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Saldo: <span className={totalEntries - totalExits >= 0 ? "text-emerald-600 font-medium" : "text-destructive font-medium"}>{fmt(totalEntries - totalExits)}</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Channel KPI cards */}
      {channelFilter === "all" && byChannel.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {byChannel.map((ch, i) => {
            const pct = allTotal > 0 ? ((ch.total / allTotal) * 100).toFixed(0) : "0";
            return (
              <Card key={ch.channel} className="cursor-pointer hover:border-primary/40 transition-colors" onClick={() => setChannelFilter(ch.channel)}>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                    {channelIcons[ch.channel]} {channelLabels[ch.channel] || ch.channel}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <p className="text-lg font-bold">{fmt(ch.total)}</p>
                    <Badge variant="secondary" className="text-[10px]">{pct}%</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{ch.count} vendas</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Charts */}
      <SalesCharts orders={orders} previousOrders={previousOrders} period={period} />

      <div className="grid md:grid-cols-2 gap-6">
        {/* By channel pie */}
        {channelFilter === "all" && byChannel.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center gap-2">
                <Store className="h-4 w-4" /> Vendas por Canal
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="50%" height={180}>
                  <PieChart>
                    <Pie
                      data={byChannel.map((ch) => ({ name: channelLabels[ch.channel] || ch.channel, value: ch.total }))}
                      dataKey="value" cx="50%" cy="50%" innerRadius={35} outerRadius={65} paddingAngle={3}
                    >
                      {byChannel.map((_, i) => (
                        <Cell key={i} fill={CHANNEL_COLORS[i % CHANNEL_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: number) => fmt(value)}
                      contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px", color: "hsl(var(--foreground))" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex-1 space-y-2">
                  {byChannel.map((ch, i) => {
                    const pct = allTotal > 0 ? ((ch.total / allTotal) * 100).toFixed(0) : "0";
                    return (
                      <div key={ch.channel} className="flex items-center gap-2 text-xs">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: CHANNEL_COLORS[i % CHANNEL_COLORS.length] }} />
                        <span className="flex-1 truncate">{channelLabels[ch.channel] || ch.channel}</span>
                        <span className="font-medium">{pct}%</span>
                        <span className="text-muted-foreground">{fmt(ch.total)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>
        )}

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
            )}
          </CardContent>
        </Card>

        {/* By operator */}
        {channelFilter !== "all" && (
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
        )}
      </div>

      {/* By operator when "all" */}
      {channelFilter === "all" && (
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
      )}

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

      {/* Recent orders */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Vendas Recentes</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Canal</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Pagamento</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Data</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">Sem dados</TableCell></TableRow>
              )}
              {orders.slice(0, 20).map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-mono text-xs">{o.order_number}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px] gap-1">
                      {channelIcons[o.order_type]}
                      {channelLabels[o.order_type] || o.order_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">{o.customer_name || "—"}</TableCell>
                  <TableCell className="text-xs">{paymentLabels[o.payment_method || "cash"] || o.payment_method}</TableCell>
                  <TableCell className="text-right font-medium">{fmt(Number(o.total_amount))}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{fmtDate(o.created_at)}</TableCell>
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
                <TableHead>Operador</TableHead>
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
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Sem dados</TableCell></TableRow>
              )}
              {registers.map((r) => {
                const expected = registerExpected[r.id] || 0;
                const closing = Number(r.closing_amount || 0);
                const diff = r.status === "closed" ? closing - expected : 0;
                return (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-sm">{operatorNameMap[r.operator_id] || "—"}</TableCell>
                    <TableCell>{fmtDate(r.opened_at)}</TableCell>
                    <TableCell>{r.closed_at ? fmtDate(r.closed_at) : <Badge variant="outline" className="text-[10px] text-emerald-600 border-emerald-300">Aberto</Badge>}</TableCell>
                    <TableCell className="text-right">{fmt(Number(r.opening_amount))}</TableCell>
                    <TableCell className="text-right">{fmt(expected)}</TableCell>
                    <TableCell className="text-right">{r.status === "closed" ? fmt(closing) : "—"}</TableCell>
                    <TableCell className={`text-right font-medium ${diff > 0 ? "text-emerald-600" : diff < 0 ? "text-destructive" : ""}`}>
                      {r.status === "closed" ? fmt(diff) : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Unified Cash Flow */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Fluxo de Caixa (Vendas + Movimentações)</CardTitle>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            onClick={() => {
              if (openRegister) {
                setShowMovement(true);
              } else {
                toast({ title: "Abra o caixa primeiro", description: "É necessário ter um caixa aberto para registrar movimentações.", variant: "destructive" });
              }
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Nova
          </Button>
        </CardHeader>
        <CardContent>
          {unifiedFlow.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-6">Nenhuma movimentação no período</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Descrição</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {unifiedFlow.slice(0, 50).map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-sm">{fmtDate(item.created_at)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {item.type === "sale" ? (
                          <DollarSign className="h-3.5 w-3.5 text-emerald-500" />
                        ) : item.type === "deposit" ? (
                          <ArrowDownCircle className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" />
                        )}
                        <span className={`text-xs font-medium ${item.type === "withdrawal" ? "text-destructive" : "text-emerald-600"}`}>
                          {item.type === "sale" ? "Venda" : item.type === "deposit" ? "Entrada" : "Saída"}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{item.category}</TableCell>
                    <TableCell className={`text-right font-medium ${item.type === "withdrawal" ? "text-destructive" : "text-emerald-600"}`}>
                      {item.type === "withdrawal" ? "-" : "+"}{fmt(item.amount)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{item.description}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Cash movement dialog */}
      <CashMovementDialog
        open={showMovement}
        onClose={() => setShowMovement(false)}
        onConfirm={(type, amount, reason, category) => addMovement.mutate({ type, amount, reason, category })}
        isProcessing={addMovement.isPending}
      />
    </div>
  );
}
