import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { format, subDays, startOfMonth, subMonths, getDaysInMonth, eachDayOfInterval, parseISO, differenceInDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarIcon, DollarSign, ShoppingBag, TrendingUp, TrendingDown, XCircle,
  ArrowUpRight, ArrowDownRight, Clock, CalendarDays, Lightbulb,
  BarChart3, Receipt, Target, Repeat, Download, CreditCard, Users,
  Package as PackageIcon, Store, Truck, UtensilsCrossed, Plus, ArrowDownCircle, ArrowUpCircle, FileText, FileSpreadsheet,
  Pencil, Trash2,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useReports } from "@/hooks/useReports";
import { PageHeader } from "@/components/admin/PageHeader";
import { SalesCharts } from "@/components/admin/SalesCharts";
import { CashMovementDialog } from "@/components/pos/CashMovementDialog";
import { exportReportsPDF, exportReportsExcel } from "@/lib/export-reports";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ExpenseDialog, EXPENSE_CATEGORIES, type ExpenseFormData } from "@/components/admin/ExpenseDialog";

const COLORS = [
  "hsl(var(--primary))",
  "hsl(var(--chart-2, 160 60% 45%))",
  "hsl(var(--chart-3, 30 80% 55%))",
  "hsl(var(--chart-4, 280 65% 60%))",
  "hsl(var(--chart-5, 340 75% 55%))",
];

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

const paymentLabels: Record<string, string> = {
  pix: "PIX",
  credit_card: "Cartão Crédito",
  debit_card: "Cartão Débito",
  cash: "Dinheiro",
  other: "Outro",
};

type Preset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";

const fmt = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Reports() {
  const { restaurant } = useRestaurant();
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();

  const [preset, setPreset] = useState<Preset>("7d");
  const [customStart, setCustomStart] = useState<Date>(subDays(new Date(), 7));
  const [customEnd, setCustomEnd] = useState<Date>(new Date());
  const [showMovement, setShowMovement] = useState(false);
  const [cashChannelFilter, setCashChannelFilter] = useState<string>("all");
  const [cashPaymentFilter, setCashPaymentFilter] = useState<string>("all");
  const [compareMode, setCompareMode] = useState<"auto" | "prev_month" | "custom">("auto");
  const [compareStart, setCompareStart] = useState<Date>(subDays(new Date(), 14));
  const [compareEnd, setCompareEnd] = useState<Date>(subDays(new Date(), 8));
  const [showExpense, setShowExpense] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any>(null);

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

  const { customPrevStart, customPrevEnd } = useMemo(() => {
    if (compareMode === "auto") return { customPrevStart: undefined, customPrevEnd: undefined };
    if (compareMode === "prev_month") {
      const ps = subMonths(startDate, 1);
      const pe = subMonths(endDate, 1);
      return { customPrevStart: ps, customPrevEnd: pe };
    }
    return { customPrevStart: compareStart, customPrevEnd: compareEnd };
  }, [compareMode, startDate, endDate, compareStart, compareEnd]);

  const data = useReports(startDate, endDate, customPrevStart, customPrevEnd);

  // Comparison period label for KPI cards
  const comparisonLabel = useMemo(() => {
    const periodDays = differenceInDays(endDate, startDate) + 1;
    const prevStart = customPrevStart ?? subDays(startDate, periodDays);
    const prevEnd = customPrevEnd ?? subDays(startDate, 1);
    return `vs ${format(prevStart, "dd/MM")} - ${format(prevEnd, "dd/MM")}`;
  }, [startDate, endDate, customPrevStart, customPrevEnd]);

  const presets: { key: Preset; label: string }[] = [
    { key: "today", label: "Hoje" },
    { key: "yesterday", label: "Ontem" },
    { key: "7d", label: "7 dias" },
    { key: "30d", label: "30 dias" },
    { key: "month", label: "Mês atual" },
    { key: "custom", label: "Personalizado" },
  ];

  // === MONTHLY COMPARISON DATA ===
  const now = new Date();
  const curMonthStart = startOfMonth(now);
  const prevMonthStart = startOfMonth(subMonths(now, 1));
  const prevMonthEnd = subDays(curMonthStart, 1);

  const { data: monthlyComparison } = useQuery({
    queryKey: ["reports-monthly-compare", restaurant?.id],
    queryFn: async () => {
      const curStart = format(curMonthStart, "yyyy-MM-dd'T'00:00:00");
      const curEnd = format(now, "yyyy-MM-dd'T'23:59:59");
      const pStart = format(prevMonthStart, "yyyy-MM-dd'T'00:00:00");
      const pEnd = format(prevMonthEnd, "yyyy-MM-dd'T'23:59:59");

      const [curRes, prevRes] = await Promise.all([
        supabase.from("orders").select("total_amount, created_at, status")
          .eq("restaurant_id", restaurant!.id).gte("created_at", curStart).lte("created_at", curEnd),
        supabase.from("orders").select("total_amount, created_at, status")
          .eq("restaurant_id", restaurant!.id).gte("created_at", pStart).lte("created_at", pEnd),
      ]);
      if (curRes.error) throw curRes.error;
      if (prevRes.error) throw prevRes.error;

      const curActive = (curRes.data || []).filter(o => o.status !== "cancelled");
      const prevActive = (prevRes.data || []).filter(o => o.status !== "cancelled");

      const daysInCur = now.getDate();
      const daysInPrev = getDaysInMonth(prevMonthStart);
      const maxDays = Math.max(daysInCur, daysInPrev);

      const curByDay: Record<number, number> = {};
      curActive.forEach(o => { const d = parseISO(o.created_at).getDate(); curByDay[d] = (curByDay[d] || 0) + Number(o.total_amount); });
      const prevByDay: Record<number, number> = {};
      prevActive.forEach(o => { const d = parseISO(o.created_at).getDate(); prevByDay[d] = (prevByDay[d] || 0) + Number(o.total_amount); });

      const chartData = [];
      let curAcc = 0, prevAcc = 0;
      for (let i = 1; i <= maxDays; i++) {
        curAcc += curByDay[i] || 0;
        prevAcc += prevByDay[i] || 0;
        chartData.push({
          day: i,
          atual: i <= daysInCur ? Number(curAcc.toFixed(2)) : null,
          anterior: i <= daysInPrev ? Number(prevAcc.toFixed(2)) : null,
        });
      }

      const curTotal = curActive.reduce((s, o) => s + Number(o.total_amount), 0);
      const prevTotal = prevActive.reduce((s, o) => s + Number(o.total_amount), 0);

      return {
        chartData,
        curMonth: format(curMonthStart, "MMMM", { locale: ptBR }),
        prevMonth: format(prevMonthStart, "MMMM", { locale: ptBR }),
        curTotal,
        prevTotal,
        delta: prevTotal > 0 ? ((curTotal - prevTotal) / prevTotal) * 100 : null,
      };
    },
    enabled: !!restaurant?.id,
  });

  // === CASH TAB DATA ===
  const rangeStart = format(startDate, "yyyy-MM-dd'T'00:00:00");
  const rangeEnd = format(endDate, "yyyy-MM-dd'T'23:59:59");

  const { data: cashOrders = [] } = useQuery({
    queryKey: ["reports-cash-orders", restaurant?.id, rangeStart, rangeEnd],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  const { data: registers = [] } = useQuery({
    queryKey: ["reports-cash-registers", restaurant?.id, rangeStart, rangeEnd],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("cash_registers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("opened_at", rangeStart)
        .lte("opened_at", rangeEnd)
        .order("opened_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!restaurant?.id,
  });

  const { data: operatorProfiles = [] } = useQuery({
    queryKey: ["reports-operator-profiles", registers.map((r) => r.operator_id)],
    queryFn: async () => {
      const ids = [...new Set(registers.map((r) => r.operator_id))];
      if (ids.length === 0) return [];
      const { data, error } = await supabase.from("profiles").select("user_id, full_name").in("user_id", ids);
      if (error) throw error;
      return data || [];
    },
    enabled: registers.length > 0,
  });

  const operatorNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    operatorProfiles.forEach((p) => { map[p.user_id] = p.full_name || "Sem nome"; });
    return map;
  }, [operatorProfiles]);

  const { data: movements = [] } = useQuery({
    queryKey: ["reports-cash-movements", registers.map((r) => r.id)],
    queryFn: async () => {
      const ids = registers.map((r) => r.id);
      if (ids.length === 0) return [];
      const { data, error } = await supabase.from("cash_movements").select("*").in("cash_register_id", ids).order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: registers.length > 0,
  });

  const { data: openRegister } = useQuery({
    queryKey: ["open_cash_register", restaurant?.id],
    queryFn: async () => {
      const { data } = await supabase.from("cash_registers").select("*").eq("restaurant_id", restaurant!.id).eq("status", "open").maybeSingle();
      return data;
    },
    enabled: !!restaurant?.id,
  });

  const addMovement = useMutation({
    mutationFn: async ({ type, amount, reason, category }: { type: "withdrawal" | "deposit"; amount: number; reason: string; category?: string }) => {
      if (!openRegister) throw new Error("Nenhum caixa aberto");
      const { error } = await supabase.from("cash_movements").insert({
        cash_register_id: openRegister.id, type: type as any, amount, reason, category, operator_id: user!.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reports-cash-movements"] });
      toast({ title: "Movimentação registrada!" });
      setShowMovement(false);
    },
    onError: (e) => toast({ title: "Erro", description: e.message, variant: "destructive" }),
  });

  // Filtered cash orders by channel and payment method
  const filteredCashOrders = useMemo(() => {
    let filtered = cashOrders;
    if (cashChannelFilter !== "all") filtered = filtered.filter(o => o.order_type === cashChannelFilter);
    if (cashPaymentFilter !== "all") filtered = filtered.filter(o => o.payment_method === cashPaymentFilter);
    return filtered;
  }, [cashOrders, cashChannelFilter, cashPaymentFilter]);

  // Cash computed values
  const manualDeposits = movements.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
  const manualWithdrawals = movements.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);
  const cashSalesTotal = filteredCashOrders.reduce((s, o) => s + Number(o.total_amount), 0);
  const totalEntries = cashSalesTotal + manualDeposits;
  const totalExits = manualWithdrawals;

  // Withdrawal categories for DRE integration
  const withdrawalsByDRECategory = useMemo(() => {
    const map = new Map<string, number>();
    movements.filter(m => m.type === "withdrawal").forEach(m => {
      const cat = (m as any).category || "Outros";
      map.set(cat, (map.get(cat) || 0) + Number(m.amount));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [movements]);

  const totalCashWithdrawals = manualWithdrawals;

  // Deposit totals for DRE "Other Income"
  const totalCashDeposits = manualDeposits;

  // unifiedFlow moved below expenses query

  const registerExpected = useMemo(() => {
    const map: Record<string, number> = {};
    registers.forEach((r) => {
      if (r.status === "closed") {
        map[r.id] = Number(r.expected_closing_amount || 0);
      } else {
        const regMov = movements.filter((m) => m.cash_register_id === r.id);
        const deps = regMov.filter((m) => m.type === "deposit").reduce((s, m) => s + Number(m.amount), 0);
        const wds = regMov.filter((m) => m.type === "withdrawal").reduce((s, m) => s + Number(m.amount), 0);
        const cs = cashOrders.filter((o) => o.payment_method === "cash" && new Date(o.created_at) >= new Date(r.opened_at)).reduce((s, o) => s + Number(o.total_amount), 0);
        map[r.id] = Number(r.opening_amount) + deps - wds + cs;
      }
    });
    return map;
  }, [registers, movements, cashOrders]);

  // === EXPENSES ===
  const { data: expenses = [], refetch: refetchExpenses } = useQuery({
    queryKey: ["operational-expenses", restaurant?.id, rangeStart, rangeEnd],
    queryFn: async () => {
      const { data: d, error } = await supabase
        .from("operational_expenses")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .gte("reference_month", format(startDate, "yyyy-MM-01"))
        .lte("reference_month", format(endDate, "yyyy-MM-01"))
        .order("reference_month", { ascending: false });
      if (error) throw error;
      return d || [];
    },
    enabled: !!restaurant?.id,
  });

  const addExpense = useMutation({
    mutationFn: async (formData: ExpenseFormData) => {
      const { error } = await supabase.from("operational_expenses").insert({
        restaurant_id: restaurant!.id,
        category: formData.category,
        description: formData.description || null,
        amount: formData.amount,
        reference_month: formData.reference_month,
        is_recurring: formData.is_recurring,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      refetchExpenses();
      setShowExpense(false);
      toast({ title: "Despesa registrada" });
    },
  });

  const updateExpense = useMutation({
    mutationFn: async ({ id, ...formData }: ExpenseFormData & { id: string }) => {
      const { error } = await supabase.from("operational_expenses").update({
        category: formData.category,
        description: formData.description || null,
        amount: formData.amount,
        reference_month: formData.reference_month,
        is_recurring: formData.is_recurring,
      }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      refetchExpenses();
      setEditingExpense(null);
      toast({ title: "Despesa atualizada" });
    },
  });

  const deleteExpense = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("operational_expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      refetchExpenses();
      toast({ title: "Despesa removida" });
    },
  });

  const expensesByCategory = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach(e => {
      map.set(e.category, (map.get(e.category) || 0) + Number(e.amount));
    });
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);

  // === CMV DATA FOR DRE ===
  const { data: cmvRecipes = [] } = useQuery({
    queryKey: ["cmv-recipes-dre", restaurant?.id],
    queryFn: async () => {
      const { data: products } = await supabase.from("products").select("id").eq("restaurant_id", restaurant!.id);
      if (!products?.length) return [];
      const { data: recipes, error } = await supabase.from("product_recipes").select("product_id, ingredient_id, quantity, ingredients(cost_per_unit)").in("product_id", products.map(p => p.id));
      if (error) throw error;
      return recipes || [];
    },
    enabled: !!restaurant?.id,
  });

  const cmvIdeal = useMemo(() => {
    if (!cmvRecipes.length || !cashOrders.length) return 0;
    const costMap = new Map<string, number>();
    for (const r of cmvRecipes as any[]) {
      const pid = r.product_id;
      const ingCost = r.ingredients?.cost_per_unit || 0;
      costMap.set(pid, (costMap.get(pid) || 0) + ingCost * r.quantity);
    }
    let total = 0;
    for (const order of cashOrders) {
      const items = (order.items || []) as any[];
      for (const item of items) {
        if (!item.product_id) continue;
        const cost = costMap.get(item.product_id);
        if (cost) total += cost * item.quantity;
      }
    }
    return total;
  }, [cmvRecipes, cashOrders]);

  // === UNIFIED FLOW (after expenses are available) ===
  const unifiedFlow = useMemo(() => {
    type FlowItem = { id: string; created_at: string; type: "sale" | "deposit" | "withdrawal" | "expense"; amount: number; description: string; category: string };
    const items: FlowItem[] = [];
    filteredCashOrders.forEach((o) => {
      items.push({ id: o.id, created_at: o.created_at, type: "sale", amount: Number(o.total_amount), description: `Venda #${o.order_number} - ${o.customer_name || "Cliente"}`, category: channelLabels[o.order_type] || o.order_type });
    });
    movements.forEach((m) => {
      items.push({ id: m.id, created_at: m.created_at, type: m.type as "deposit" | "withdrawal", amount: Number(m.amount), description: m.reason || "—", category: (m as any).category || "Manual" });
    });
    expenses.forEach((e) => {
      const catLabel = EXPENSE_CATEGORIES.find(c => c.value === e.category)?.label || e.category;
      items.push({ id: e.id, created_at: e.created_at, type: "expense", amount: Number(e.amount), description: e.description || catLabel, category: `Despesa: ${catLabel}` });
    });
    return items.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [filteredCashOrders, movements, expenses]);

  // === DRE DATA (integrated: operational expenses + cash withdrawals + deposits + CMV) ===
  const dreData = useMemo(() => {
    const vendasPorCanal = data.orderTypeBreakdown;
    const totalAllExpenses = totalExpenses + totalCashWithdrawals;
    const lucroBruto = data.netRevenue - cmvIdeal;
    const resultado = lucroBruto + totalCashDeposits - totalAllExpenses;
    return {
      receitaBruta: data.totalRevenue,
      cancelamentos: data.cancelledCount,
      taxaCancelamento: data.cancelledRate,
      taxasEntrega: data.totalDeliveryFees,
      receitaLiquida: data.netRevenue,
      cmvIdeal,
      lucroBruto,
      margemBruta: data.netRevenue > 0 ? (lucroBruto / data.netRevenue) * 100 : 0,
      totalOrders: data.totalOrders,
      avgTicket: data.avgTicket,
      vendasPorCanal,
      paymentBreakdown: data.paymentBreakdown,
      totalExpenses,
      expensesByCategory,
      totalCashWithdrawals,
      withdrawalsByDRECategory,
      totalCashDeposits,
      totalAllExpenses,
      resultado,
    };
  }, [data, totalExpenses, expensesByCategory, totalCashWithdrawals, withdrawalsByDRECategory, totalCashDeposits, cmvIdeal]);

  // === CASH FLOW STATEMENT (integrated with operational expenses) ===
  const cashFlowStatement = useMemo(() => {
    const vendasDinheiro = filteredCashOrders.filter(o => o.payment_method === "cash").reduce((s, o) => s + Number(o.total_amount), 0);
    const vendasPix = filteredCashOrders.filter(o => o.payment_method === "pix").reduce((s, o) => s + Number(o.total_amount), 0);
    const vendasCartaoCredito = filteredCashOrders.filter(o => o.payment_method === "credit_card").reduce((s, o) => s + Number(o.total_amount), 0);
    const vendasCartaoDebito = filteredCashOrders.filter(o => o.payment_method === "debit_card").reduce((s, o) => s + Number(o.total_amount), 0);
    const vendasOutros = filteredCashOrders.filter(o => !o.payment_method || o.payment_method === "other").reduce((s, o) => s + Number(o.total_amount), 0);

    const depositsByCategory = new Map<string, number>();
    const withdrawalsByCategory = new Map<string, number>();
    movements.forEach(m => {
      const cat = (m as any).category || "Outros";
      if (m.type === "deposit") {
        depositsByCategory.set(cat, (depositsByCategory.get(cat) || 0) + Number(m.amount));
      } else {
        withdrawalsByCategory.set(cat, (withdrawalsByCategory.get(cat) || 0) + Number(m.amount));
      }
    });

    const totalOpening = registers.reduce((s, r) => s + Number(r.opening_amount), 0);
    const saldoFinal = totalOpening + cashSalesTotal + manualDeposits - manualWithdrawals - totalExpenses;

    return {
      vendasDinheiro, vendasPix, vendasCartaoCredito, vendasCartaoDebito, vendasOutros,
      totalVendas: cashSalesTotal,
      depositsByCategory: Array.from(depositsByCategory.entries()),
      withdrawalsByCategory: Array.from(withdrawalsByCategory.entries()),
      manualDeposits, manualWithdrawals,
      totalOpening, saldoFinal,
      totalExpenses, expensesByCategory,
    };
  }, [filteredCashOrders, movements, registers, cashSalesTotal, manualDeposits, manualWithdrawals, totalExpenses, expensesByCategory]);

  // === ONLINE PAYMENT TRANSACTIONS (período) ===
  const { data: onlineTransactions = [] } = useQuery({
    queryKey: ["reports-online-transactions", restaurant?.id, rangeStart, rangeEnd],
    enabled: !!restaurant?.id,
    staleTime: 60_000,
    queryFn: async () => {
      const { data: tx, error } = await supabase
        .from("payment_transactions")
        .select("created_at, transaction_status, payment_method, provider, amount_gross, amount_net, gateway_fee_amount, platform_fee_amount, order_id")
        .eq("restaurant_id", restaurant!.id)
        .gte("created_at", rangeStart)
        .lte("created_at", rangeEnd)
        .order("created_at", { ascending: false })
        .limit(2000);
      if (error) throw error;
      const orderIds = [...new Set((tx || []).map((t) => t.order_id).filter(Boolean))] as string[];
      let orderMap = new Map<string, { order_number: number | null; customer_name: string | null }>();
      if (orderIds.length) {
        const { data: ords } = await supabase
          .from("orders")
          .select("id, order_number, customer_name")
          .in("id", orderIds);
        (ords || []).forEach((o) => orderMap.set(o.id, { order_number: o.order_number, customer_name: o.customer_name }));
      }
      return (tx || []).map((t) => ({ ...t, order: orderMap.get(t.order_id as string) || null }));
    },
  });

  const onlinePaymentsExport = useMemo(() => {
    if (!onlineTransactions.length) return undefined;
    const statusLabels: Record<string, string> = {
      paid: "Pago", pending: "Pendente", authorized: "Autorizado", failed: "Falhou",
      refunded: "Estornado", chargeback: "Chargeback", cancelled: "Cancelado",
    };
    const methodLabelsLocal: Record<string, string> = {
      pix: "PIX", credit_card: "Cartão de crédito", debit_card: "Cartão de débito",
    };
    let totalGross = 0, gatewayFees = 0, platformFees = 0, netReceived = 0;
    let refundedTotal = 0, chargebackTotal = 0;
    let paidCount = 0, refundedCount = 0, chargebackCount = 0, pendingCount = 0, failedCount = 0;
    const byMethodMap = new Map<string, { count: number; total: number }>();
    const transactions = onlineTransactions.map((t: any) => {
      const status = String(t.transaction_status || "");
      const gross = Number(t.amount_gross) || 0;
      const gw = Number(t.gateway_fee_amount) || 0;
      const pf = Number(t.platform_fee_amount) || 0;
      const net = Number(t.amount_net) || 0;
      if (status === "paid") {
        totalGross += gross; gatewayFees += gw; platformFees += pf; netReceived += net; paidCount++;
        const methodKey = String(t.payment_method || "other");
        const cur = byMethodMap.get(methodKey) || { count: 0, total: 0 };
        cur.count += 1; cur.total += gross;
        byMethodMap.set(methodKey, cur);
      } else if (status === "refunded") { refundedTotal += gross; refundedCount++; }
      else if (status === "chargeback") { chargebackTotal += gross; chargebackCount++; }
      else if (status === "pending" || status === "authorized") { pendingCount++; }
      else if (status === "failed" || status === "cancelled") { failedCount++; }
      return {
        date: fmtDate(t.created_at),
        orderNumber: t.order?.order_number ? `#${t.order.order_number}` : "—",
        customer: t.order?.customer_name || "—",
        method: methodLabelsLocal[String(t.payment_method)] || String(t.payment_method || "—"),
        provider: String(t.provider || "—"),
        status: statusLabels[status] || status || "—",
        gross, gatewayFee: gw, platformFee: pf, net,
      };
    });
    const byMethod = Array.from(byMethodMap.entries())
      .map(([k, v]) => ({ label: methodLabelsLocal[k] || k, count: v.count, total: v.total }))
      .sort((a, b) => b.total - a.total);
    return {
      summary: {
        totalGross, gatewayFees, platformFees, netReceived,
        refundedTotal, chargebackTotal,
        paidCount, refundedCount, chargebackCount, pendingCount, failedCount,
        totalCount: onlineTransactions.length,
      },
      byMethod,
      transactions,
    };
  }, [onlineTransactions]);

  const buildExportData = () => ({
    restaurantName: restaurant?.name || "",
    periodLabel: `${format(startDate, "dd/MM/yyyy")} a ${format(endDate, "dd/MM/yyyy")}`,
    summary: {
      totalRevenue: data.totalRevenue, netRevenue: data.netRevenue, avgTicket: data.avgTicket,
      totalOrders: data.totalOrders, cancelledCount: data.cancelledCount, cancelledRate: data.cancelledRate,
      conversionRate: data.conversionRate, ordersPerDay: data.ordersPerDay, totalDeliveryFees: data.totalDeliveryFees,
    },
    dailySales: data.dailySales,
    orderTypeBreakdown: data.orderTypeBreakdown,
    paymentBreakdown: data.paymentBreakdown,
    productRanking: data.productRanking,
    weekdayData: data.weekdayData,
    hourlyData: data.hourlyData,
    shifts: registers.map((r) => {
      const expected = registerExpected[r.id] || 0;
      const closing = r.status === "closed" ? Number(r.closing_amount || 0) : null;
      return {
        operator: operatorNameMap[r.operator_id] || "—",
        openedAt: fmtDate(r.opened_at),
        closedAt: r.closed_at ? fmtDate(r.closed_at) : null,
        opening: Number(r.opening_amount),
        expected,
        closing,
        diff: r.status === "closed" ? (closing! - expected) : null,
        status: r.status === "closed" ? "Fechado" : "Aberto",
      };
    }),
    cashFlow: unifiedFlow.map((item) => ({
      date: fmtDate(item.created_at),
      type: item.type === "sale" ? "Venda" : item.type === "deposit" ? "Entrada" : item.type === "expense" ? "Despesa" : "Saída",
      amount: item.amount,
      category: item.category,
      description: item.description,
    })),
    cashSummary: { totalEntries, totalExits, salesTotal: cashSalesTotal, deposits: manualDeposits, withdrawals: manualWithdrawals },
    dre: {
      receitaBruta: dreData.receitaBruta,
      cancelamentos: dreData.cancelamentos,
      taxasEntrega: dreData.taxasEntrega,
      receitaLiquida: dreData.receitaLiquida,
      cmvIdeal: dreData.cmvIdeal,
      lucroBruto: dreData.lucroBruto,
      margemBruta: dreData.margemBruta,
      despesasOperacionais: dreData.totalExpenses,
      despesasPorCategoria: dreData.expensesByCategory.map(([cat, val]) => ({
        label: EXPENSE_CATEGORIES.find(c => c.value === cat)?.label || cat, value: val,
      })),
      retiradasCaixa: dreData.totalCashWithdrawals,
      retiradasPorCategoria: dreData.withdrawalsByDRECategory.map(([cat, val]) => ({ label: cat, value: val })),
      depositosCaixa: dreData.totalCashDeposits,
      resultadoOperacional: dreData.resultado,
      margemOperacional: dreData.receitaLiquida > 0 ? ((dreData.resultado / dreData.receitaLiquida) * 100) : 0,
    },
    cashFlowStatement: {
      saldoInicial: cashFlowStatement.totalOpening,
      vendasDinheiro: cashFlowStatement.vendasDinheiro,
      vendasPix: cashFlowStatement.vendasPix,
      vendasCartaoCredito: cashFlowStatement.vendasCartaoCredito,
      vendasCartaoDebito: cashFlowStatement.vendasCartaoDebito,
      vendasOutros: cashFlowStatement.vendasOutros,
      totalVendas: cashFlowStatement.totalVendas,
      depositos: cashFlowStatement.manualDeposits,
      retiradas: cashFlowStatement.manualWithdrawals,
      despesasOperacionais: cashFlowStatement.totalExpenses,
      despesasPorCategoria: cashFlowStatement.expensesByCategory.map(([cat, val]) => ({
        label: EXPENSE_CATEGORIES.find(c => c.value === cat)?.label || cat, value: val,
      })),
      saldoFinal: cashFlowStatement.saldoFinal,
    },
    onlinePayments: onlinePaymentsExport,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Relatórios"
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
        <div className="ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <Download className="h-4 w-4" /> Exportar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => exportReportsPDF(buildExportData())} className="gap-2">
                <FileText className="h-4 w-4" /> PDF
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportReportsExcel(buildExportData())} className="gap-2">
                <FileSpreadsheet className="h-4 w-4" /> Excel
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Comparison period selector */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground text-xs">Comparar com:</span>
        <Select value={compareMode} onValueChange={(v) => setCompareMode(v as "auto" | "prev_month" | "custom")}>
          <SelectTrigger className="w-[200px] h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="auto">Período anterior (auto)</SelectItem>
            <SelectItem value="prev_month">Mesmo período mês passado</SelectItem>
            <SelectItem value="custom">Período personalizado</SelectItem>
          </SelectContent>
        </Select>
        {compareMode === "custom" && (
          <div className="flex items-center gap-2">
            <DatePicker date={compareStart} onSelect={(d) => d && setCompareStart(d)} />
            <span className="text-muted-foreground text-xs">até</span>
            <DatePicker date={compareEnd} onSelect={(d) => d && setCompareEnd(d)} />
          </div>
        )}
        {compareMode !== "auto" && customPrevStart && customPrevEnd && (
          <span className="text-[11px] text-muted-foreground">
            ({format(customPrevStart, "dd/MM/yy")} a {format(customPrevEnd, "dd/MM/yy")})
          </span>
        )}
      </div>

      {data.isLoading ? (
        <div className="grid gap-4 md:grid-cols-4">
          {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
      ) : (
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="flex-wrap">
            <TabsTrigger value="overview">Visão Geral</TabsTrigger>
            <TabsTrigger value="sales">Vendas</TabsTrigger>
            <TabsTrigger value="dre">DRE</TabsTrigger>
            <TabsTrigger value="cashflow">Fluxo de Caixa</TabsTrigger>
            <TabsTrigger value="cash">Caixa</TabsTrigger>
          </TabsList>

          {/* === VISÃO GERAL === */}
          <TabsContent value="overview" className="space-y-6">
            {/* KPI Row 1 */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <KPICard icon={DollarSign} title="Faturamento Bruto" value={fmt(data.totalRevenue)} delta={data.revenueDelta} compareLabel={comparisonLabel} color="emerald" />
              <KPICard icon={TrendingUp} title="Ticket Médio" value={fmt(data.avgTicket)} delta={data.ticketDelta} compareLabel={comparisonLabel} color="blue" />
              <KPICard icon={ShoppingBag} title="Total de Pedidos" value={String(data.totalOrders)} delta={data.ordersDelta} compareLabel={comparisonLabel} color="violet" />
              <KPICard icon={XCircle} title="Cancelados" value={`${data.cancelledCount} (${data.cancelledRate.toFixed(1)}%)`} color="red" />
            </div>

            {/* KPI Row 2 */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <KPICard icon={Receipt} title="Faturamento Líquido" value={fmt(data.netRevenue)} subtitle={`Taxas: ${fmt(data.totalDeliveryFees)}`} color="emerald" />
              <KPICard icon={Target} title="Taxa de Conversão" value={`${data.conversionRate.toFixed(1)}%`} subtitle="Pedidos concluídos vs total" color="blue" />
              <KPICard icon={Repeat} title="Melhor Canal" value={data.bestChannel ? data.bestChannel.label : "—"} subtitle={data.bestChannel ? `${fmt(data.bestChannel.total)} (${data.bestChannel.percentage.toFixed(0)}%)` : ""} color="violet" />
              <KPICard icon={CalendarDays} title="Pedidos/Dia" value={data.ordersPerDay.toFixed(1)} subtitle="Média diária" color="amber" />
            </div>

            {/* Insights */}
            {data.insights.length > 0 && (
              <Card className="border-primary/20 bg-primary/5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-primary" /> Insights Automáticos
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

            {/* Daily evolution */}
            <Card className="border-border/40">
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
                        formatter={(value: number, name: string) => [name === "total" ? fmt(value) : value, name === "total" ? "Vendas" : "Pedidos"]}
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

            {/* Monthly comparison */}
            {monthlyComparison && (
              <Card className="border-border/40">
                <CardHeader className="pb-2 flex flex-row items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-semibold">Evolução Mensal Acumulada</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5 capitalize">
                      {monthlyComparison.curMonth} vs {monthlyComparison.prevMonth}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary inline-block" /> {fmt(monthlyComparison.curTotal)}</span>
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full inline-block" style={{ background: "hsl(var(--muted-foreground))" }} /> {fmt(monthlyComparison.prevTotal)}</span>
                    {monthlyComparison.delta !== null && (
                      <Badge variant={monthlyComparison.delta >= 0 ? "default" : "destructive"} className="text-[10px] px-1.5 py-0">
                        {monthlyComparison.delta >= 0 ? "+" : ""}{monthlyComparison.delta.toFixed(1)}%
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={monthlyComparison.chartData}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis dataKey="day" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} label={{ value: "Dia do mês", position: "insideBottom", offset: -2, fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
                      <Tooltip
                        contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }}
                        formatter={(value: number | null, name: string) => [value !== null ? fmt(value) : "—", name === "atual" ? `${monthlyComparison.curMonth} (acum.)` : `${monthlyComparison.prevMonth} (acum.)`]}
                        labelFormatter={(label) => `Dia ${label}`}
                      />
                      <Line type="monotone" dataKey="atual" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={false} connectNulls={false} />
                      <Line type="monotone" dataKey="anterior" stroke="hsl(var(--muted-foreground))" strokeWidth={2} strokeDasharray="5 5" dot={false} connectNulls={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* === VENDAS === */}
          <TabsContent value="sales" className="space-y-6">
            {/* Order type pie + Channel bars */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Por Tipo de Pedido</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  {data.orderTypeBreakdown.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={data.orderTypeBreakdown} dataKey="total" nameKey="label" cx="50%" cy="50%" outerRadius={75}
                          label={({ label, percentage }) => `${label} ${percentage.toFixed(0)}%`}>
                          {data.orderTypeBreakdown.map((_, i) => (<Cell key={i} fill={COLORS[i % COLORS.length]} />))}
                        </Pie>
                        <Tooltip formatter={(value: number) => [fmt(value), "Receita"]} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (<EmptyChart />)}
                </CardContent>
              </Card>

              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Receita por Canal</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  {data.orderTypeBreakdown.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.orderTypeBreakdown} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                        <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                        <YAxis type="category" dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} width={80} />
                        <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} formatter={(value: number) => [fmt(value), "Receita"]} />
                        <Bar dataKey="total" fill="hsl(var(--chart-2, 160 60% 45%))" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (<EmptyChart />)}
                </CardContent>
              </Card>
            </div>

            {/* Hourly + Weekday */}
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
                      <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} formatter={(value: number, name: string) => [name === "count" ? value : fmt(value), name === "count" ? "Pedidos" : "Receita"]} />
                      <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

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
                            {w.day === data.bestWeekday?.day && w.total > 0 && <Badge variant="secondary" className="ml-2 text-[10px]">Melhor</Badge>}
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
            </div>

            {/* === COMPARATIVO: ATUAL vs ANTERIOR === */}
            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" /> Comparativo: Período Atual vs Anterior
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                  <CompareCard label="Faturamento" current={data.totalRevenue} previous={data.prevRevenue} format="currency" />
                  <CompareCard label="Pedidos" current={data.totalOrders} previous={data.prevOrderCount} />
                  <CompareCard label="Ticket Médio" current={data.avgTicket} previous={data.prevAvgTicket} format="currency" />
                  <CompareCard label="Cancelados" current={data.cancelledCount} previous={0} />
                </div>
              </CardContent>
            </Card>

            {/* Comparative hourly chart */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Clock className="h-4 w-4" /> Pedidos por Horário — Atual vs Anterior
                  </CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.hourlyData.map((h, i) => ({
                      label: h.label,
                      atual: h.count,
                      anterior: data.prevHourlyData[i]?.count || 0,
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                      <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} />
                      <Legend />
                      <Bar dataKey="atual" name="Atual" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="anterior" name="Anterior" fill="hsl(var(--muted-foreground))" opacity={0.5} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <CalendarDays className="h-4 w-4" /> Receita por Dia da Semana — Atual vs Anterior
                  </CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.weekdayData.map((w, i) => ({
                      dia: w.day,
                      atual: w.total,
                      anterior: data.prevWeekdayData[i]?.total || 0,
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis dataKey="dia" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                      <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                      <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} formatter={(value: number) => [fmt(value), ""]} />
                      <Legend />
                      <Bar dataKey="atual" name="Atual" fill="hsl(var(--chart-2, 160 60% 45%))" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="anterior" name="Anterior" fill="hsl(var(--muted-foreground))" opacity={0.5} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Comparative channel + payment */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Receita por Canal — Atual vs Anterior</CardTitle>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={(() => {
                      const allTypes = new Set([...data.orderTypeBreakdown.map(o => o.label), ...data.prevOrderTypeBreakdown.map(o => o.label)]);
                      return Array.from(allTypes).map(label => ({
                        label,
                        atual: data.orderTypeBreakdown.find(o => o.label === label)?.total || 0,
                        anterior: data.prevOrderTypeBreakdown.find(o => o.label === label)?.total || 0,
                      }));
                    })()} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                      <YAxis type="category" dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} width={80} />
                      <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} formatter={(value: number) => [fmt(value), ""]} />
                      <Legend />
                      <Bar dataKey="atual" name="Atual" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                      <Bar dataKey="anterior" name="Anterior" fill="hsl(var(--muted-foreground))" opacity={0.5} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Pagamento — Atual vs Anterior</CardTitle>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={(() => {
                      const allMethods = new Set([...data.paymentBreakdown.map(p => p.label), ...data.prevPaymentBreakdown.map(p => p.label)]);
                      return Array.from(allMethods).map(label => ({
                        label,
                        atual: data.paymentBreakdown.find(p => p.label === label)?.total || 0,
                        anterior: data.prevPaymentBreakdown.find(p => p.label === label)?.total || 0,
                      }));
                    })()} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                      <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                      <YAxis type="category" dataKey="label" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} width={110} />
                      <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} formatter={(value: number) => [fmt(value), ""]} />
                      <Legend />
                      <Bar dataKey="atual" name="Atual" fill="hsl(var(--chart-2, 160 60% 45%))" radius={[0, 4, 4, 0]} />
                      <Bar dataKey="anterior" name="Anterior" fill="hsl(var(--muted-foreground))" opacity={0.5} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Payment + Products */}
            <div className="grid gap-4 lg:grid-cols-2">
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
                  ) : (<p className="text-sm text-muted-foreground">Sem dados no período.</p>)}
                </CardContent>
              </Card>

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
                  ) : (<p className="text-sm text-muted-foreground">Nenhum produto vendido no período.</p>)}
                </CardContent>
              </Card>
            </div>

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
          </TabsContent>

          {/* === DRE === */}
          <TabsContent value="dre" className="space-y-6">
            {/* DRE Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <DollarSign className="h-3.5 w-3.5" /> Receita Bruta
                </p>
                <p className="text-xl font-bold">{fmt(dreData.receitaBruta)}</p>
              </div>
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5" /> Receita Líquida
                </p>
                <p className="text-xl font-bold">{fmt(dreData.receitaLiquida)}</p>
              </div>
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <ArrowDownCircle className="h-3.5 w-3.5" /> Total Despesas
                </p>
                <p className="text-xl font-bold text-destructive">{fmt(dreData.totalExpenses + dreData.totalCashWithdrawals)}</p>
              </div>
              <div className={cn("rounded-xl border p-4 space-y-1", dreData.resultado >= 0 ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800" : "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800")}>
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5" /> Resultado
                </p>
                <p className={cn("text-xl font-bold", dreData.resultado >= 0 ? "text-emerald-600" : "text-destructive")}>{fmt(dreData.resultado)}</p>
                {dreData.receitaLiquida > 0 && (
                  <p className="text-xs text-muted-foreground">Margem: {((dreData.resultado / dreData.receitaLiquida) * 100).toFixed(1)}%</p>
                )}
              </div>
            </div>

            {/* DRE Detailed Breakdown */}
            <Card className="border-border/40 overflow-hidden">
              <CardHeader className="pb-2 bg-muted/20">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Receipt className="h-4 w-4" /> Demonstração do Resultado (DRE)
                </CardTitle>
                <p className="text-xs text-muted-foreground">{format(startDate, "dd/MM/yyyy")} a {format(endDate, "dd/MM/yyyy")}</p>
              </CardHeader>
              <CardContent className="p-0">
                <DRESection icon={<DollarSign className="h-4 w-4 text-emerald-600" />} title="RECEITA BRUTA DE VENDAS" total={dreData.receitaBruta} positive>
                  {dreData.vendasPorCanal.map(c => (
                    <DRELine key={c.type} label={c.label} value={c.total} icon={channelIcons[c.type]} />
                  ))}
                </DRESection>

                <DRESection icon={<ArrowDownRight className="h-4 w-4 text-orange-500" />} title="DEDUÇÕES" total={-(dreData.taxasEntrega)}>
                  <DRELine label="Cancelamentos" value={0} note={`${dreData.cancelamentos} pedidos`} />
                  <DRELine label="Taxas de Entrega" value={-dreData.taxasEntrega} negative />
                </DRESection>

                <div className="flex items-center justify-between px-5 py-3 bg-primary/5 border-y border-primary/10">
                  <span className="font-bold text-sm flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-primary" /> RECEITA LÍQUIDA
                  </span>
                  <span className="font-bold text-base">{fmt(dreData.receitaLiquida)}</span>
                </div>

                {dreData.cmvIdeal > 0 && (
                  <>
                    <DRESection icon={<PackageIcon className="h-4 w-4 text-orange-500" />} title="(-) CMV — CUSTO DE MERCADORIA VENDIDA" total={-dreData.cmvIdeal} negative>
                      <DRELine label="CMV Ideal (Fichas Técnicas × Vendas)" value={-dreData.cmvIdeal} negative />
                    </DRESection>

                    <div className="flex items-center justify-between px-5 py-3 bg-emerald-50/50 border-y border-emerald-200/50 dark:bg-emerald-950/10 dark:border-emerald-800/30">
                      <span className="font-bold text-sm flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-emerald-600" /> LUCRO BRUTO
                      </span>
                      <div className="text-right">
                        <span className="font-bold text-base">{fmt(dreData.lucroBruto)}</span>
                        <span className="text-xs text-muted-foreground ml-2">Margem {dreData.margemBruta.toFixed(1)}%</span>
                      </div>
                    </div>
                  </>
                )}

                <DRESection icon={<ArrowUpCircle className="h-4 w-4 text-destructive" />} title="DESPESAS OPERACIONAIS" total={-dreData.totalExpenses} negative>
                  {dreData.expensesByCategory.map(([cat, total]) => {
                    const catLabel = EXPENSE_CATEGORIES.find(c => c.value === cat)?.label || cat;
                    return <DRELine key={cat} label={catLabel} value={-total} negative />;
                  })}
                  {dreData.expensesByCategory.length === 0 && (
                    <p className="text-xs text-muted-foreground py-2 pl-6 italic">Nenhuma despesa registrada</p>
                  )}
                </DRESection>

                <DRESection icon={<ArrowDownCircle className="h-4 w-4 text-destructive" />} title="SAÍDAS DE CAIXA (RETIRADAS)" total={-dreData.totalCashWithdrawals} negative>
                  {dreData.withdrawalsByDRECategory.map(([cat, total]) => (
                    <DRELine key={`wd-${cat}`} label={cat} value={-total} negative />
                  ))}
                  {dreData.withdrawalsByDRECategory.length === 0 && (
                    <p className="text-xs text-muted-foreground py-2 pl-6 italic">Nenhuma retirada no período</p>
                  )}
                </DRESection>

                {dreData.totalCashDeposits > 0 && (
                  <DRESection icon={<ArrowUpRight className="h-4 w-4 text-emerald-600" />} title="OUTRAS RECEITAS (DEPÓSITOS)" total={dreData.totalCashDeposits} positive />
                )}

                <div className={cn("flex items-center justify-between px-5 py-4 border-t-2", dreData.resultado >= 0 ? "bg-emerald-50 border-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-700" : "bg-red-50 border-red-300 dark:bg-red-950/20 dark:border-red-700")}>
                  <span className="font-bold text-sm flex items-center gap-2">
                    <Target className="h-4 w-4" /> RESULTADO OPERACIONAL
                  </span>
                  <span className={cn("font-bold text-lg", dreData.resultado >= 0 ? "text-emerald-600" : "text-destructive")}>{fmt(dreData.resultado)}</span>
                </div>
              </CardContent>
            </Card>

            <div className="grid md:grid-cols-2 gap-4">
              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <BarChart3 className="h-4 w-4" /> Indicadores Operacionais
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <IndicatorRow label="Total de Pedidos" value={String(dreData.totalOrders)} />
                  <IndicatorRow label="Ticket Médio" value={fmt(dreData.avgTicket)} />
                  <IndicatorRow label="Margem Operacional" value={dreData.receitaLiquida > 0 ? `${((dreData.resultado / dreData.receitaLiquida) * 100).toFixed(1)}%` : "—"} />
                  <IndicatorRow label="Taxa de Cancelamento" value={`${dreData.taxaCancelamento.toFixed(1)}%`} />
                  <IndicatorRow label="Taxa de Conversão" value={`${data.conversionRate.toFixed(1)}%`} />
                </CardContent>
              </Card>

              <Card className="border-border/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <CreditCard className="h-4 w-4" /> Formas de Pagamento
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {dreData.paymentBreakdown.map(p => (
                    <div key={p.method} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-primary" />
                        <span className="text-sm">{p.label}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-medium">{fmt(p.total)}</span>
                        <span className="text-xs text-muted-foreground ml-2">{p.percentage.toFixed(0)}%</span>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>

            {/* Expense Management */}
            <Card className="border-border/40">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-sm font-semibold">Despesas Operacionais</CardTitle>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { setEditingExpense(null); setShowExpense(true); }}>
                  <Plus className="h-3.5 w-3.5" /> Nova Despesa
                </Button>
              </CardHeader>
              <CardContent>
                {expenses.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-6">Nenhuma despesa registrada no período</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Categoria</TableHead>
                        <TableHead>Descrição</TableHead>
                        <TableHead>Mês Ref.</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                        <TableHead className="text-center">Recorrente</TableHead>
                        <TableHead className="text-right">Ações</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {expenses.map((e) => (
                        <TableRow key={e.id}>
                          <TableCell className="text-sm font-medium">{EXPENSE_CATEGORIES.find(c => c.value === e.category)?.label || e.category}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{e.description || "—"}</TableCell>
                          <TableCell className="text-sm">{format(parseISO(e.reference_month), "MMM/yy", { locale: ptBR })}</TableCell>
                          <TableCell className="text-right font-medium text-destructive">{fmt(Number(e.amount))}</TableCell>
                          <TableCell className="text-center">{e.is_recurring ? <Badge variant="outline" className="text-[10px]">Sim</Badge> : "—"}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => {
                                setEditingExpense(e);
                                setShowExpense(true);
                              }}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive" onClick={() => deleteExpense.mutate(e.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* === FLUXO DE CAIXA === */}
          <TabsContent value="cashflow" className="space-y-6">
            {/* Cash Flow Summary Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="rounded-xl border bg-card p-4 space-y-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Saldo Inicial</p>
                <p className="text-xl font-bold">{fmt(cashFlowStatement.totalOpening)}</p>
              </div>
              <div className="rounded-xl border bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800 p-4 space-y-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1"><ArrowDownCircle className="h-3.5 w-3.5 text-emerald-500" /> Entradas</p>
                <p className="text-xl font-bold text-emerald-600">{fmt(cashFlowStatement.totalVendas + cashFlowStatement.manualDeposits)}</p>
              </div>
              <div className="rounded-xl border bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800 p-4 space-y-1">
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider flex items-center gap-1"><ArrowUpCircle className="h-3.5 w-3.5 text-destructive" /> Saídas</p>
                <p className="text-xl font-bold text-destructive">{fmt(cashFlowStatement.manualWithdrawals + cashFlowStatement.totalExpenses)}</p>
              </div>
              <div className={cn("rounded-xl border p-4 space-y-1", cashFlowStatement.saldoFinal >= 0 ? "bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:border-emerald-800" : "bg-red-50 border-red-200 dark:bg-red-950/20 dark:border-red-800")}>
                <p className="text-[11px] text-muted-foreground uppercase tracking-wider">Saldo Final</p>
                <p className={cn("text-xl font-bold", cashFlowStatement.saldoFinal >= 0 ? "text-emerald-600" : "text-destructive")}>{fmt(cashFlowStatement.saldoFinal)}</p>
              </div>
            </div>

            {/* Cash Flow Detailed */}
            <Card className="border-border/40 overflow-hidden">
              <CardHeader className="pb-2 bg-muted/20">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <DollarSign className="h-4 w-4" /> Fluxo de Caixa Detalhado
                </CardTitle>
                <p className="text-xs text-muted-foreground">{format(startDate, "dd/MM/yyyy")} a {format(endDate, "dd/MM/yyyy")}</p>
              </CardHeader>
              <CardContent className="p-0">
                <div className="flex items-center justify-between px-5 py-3 bg-muted/30 border-b">
                  <span className="text-sm font-semibold flex items-center gap-2">
                    <Store className="h-4 w-4 text-muted-foreground" /> SALDO INICIAL (Abertura de Caixas)
                  </span>
                  <span className="font-bold">{fmt(cashFlowStatement.totalOpening)}</span>
                </div>

                <DRESection icon={<ArrowDownCircle className="h-4 w-4 text-emerald-600" />} title="ENTRADAS OPERACIONAIS" total={cashFlowStatement.totalVendas} positive>
                  <DRELine label="Vendas em Dinheiro" value={cashFlowStatement.vendasDinheiro} />
                  <DRELine label="Vendas em PIX" value={cashFlowStatement.vendasPix} />
                  <DRELine label="Vendas em Cartão Crédito" value={cashFlowStatement.vendasCartaoCredito} />
                  <DRELine label="Vendas em Cartão Débito" value={cashFlowStatement.vendasCartaoDebito} />
                  {cashFlowStatement.vendasOutros > 0 && <DRELine label="Vendas Outros" value={cashFlowStatement.vendasOutros} />}
                </DRESection>

                {(cashFlowStatement.depositsByCategory.length > 0 || cashFlowStatement.manualDeposits > 0) && (
                  <DRESection icon={<ArrowUpRight className="h-4 w-4 text-emerald-600" />} title="DEPÓSITOS MANUAIS" total={cashFlowStatement.manualDeposits} positive>
                    {cashFlowStatement.depositsByCategory.map(([cat, val]) => (
                      <DRELine key={`dep-${cat}`} label={cat} value={val} />
                    ))}
                  </DRESection>
                )}

                <div className="flex items-center justify-between px-5 py-3 bg-emerald-50/50 border-y border-emerald-200/50 dark:bg-emerald-950/10 dark:border-emerald-800/30">
                  <span className="font-bold text-sm text-emerald-700 dark:text-emerald-400">TOTAL DE ENTRADAS</span>
                  <span className="font-bold text-emerald-600">{fmt(cashFlowStatement.totalVendas + cashFlowStatement.manualDeposits)}</span>
                </div>

                {(cashFlowStatement.withdrawalsByCategory.length > 0 || cashFlowStatement.manualWithdrawals > 0) && (
                  <DRESection icon={<ArrowUpCircle className="h-4 w-4 text-destructive" />} title="SAÍDAS / RETIRADAS" total={-cashFlowStatement.manualWithdrawals} negative>
                    {cashFlowStatement.withdrawalsByCategory.map(([cat, val]) => (
                      <DRELine key={`wd-${cat}`} label={cat} value={-val} negative />
                    ))}
                  </DRESection>
                )}

                {cashFlowStatement.totalExpenses > 0 && (
                  <DRESection icon={<FileText className="h-4 w-4 text-destructive" />} title="DESPESAS OPERACIONAIS" total={-cashFlowStatement.totalExpenses} negative>
                    {cashFlowStatement.expensesByCategory.map(([cat, total]) => {
                      const catLabel = EXPENSE_CATEGORIES.find(c => c.value === cat)?.label || cat;
                      return <DRELine key={`exp-${cat}`} label={catLabel} value={-total} negative />;
                    })}
                  </DRESection>
                )}

                <div className={cn("flex items-center justify-between px-5 py-4 border-t-2", cashFlowStatement.saldoFinal >= 0 ? "bg-emerald-50 border-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-700" : "bg-red-50 border-red-300 dark:bg-red-950/20 dark:border-red-700")}>
                  <span className="font-bold text-sm flex items-center gap-2">
                    <Target className="h-4 w-4" /> SALDO FINAL
                  </span>
                  <span className={cn("font-bold text-lg", cashFlowStatement.saldoFinal >= 0 ? "text-emerald-600" : "text-destructive")}>{fmt(cashFlowStatement.saldoFinal)}</span>
                </div>
              </CardContent>
            </Card>

            {/* Visual chart */}
            <Card className="border-border/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Composição do Fluxo de Caixa</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[
                    { name: "Saldo Inicial", valor: cashFlowStatement.totalOpening },
                    { name: "Vendas", valor: cashFlowStatement.totalVendas },
                    { name: "Depósitos", valor: cashFlowStatement.manualDeposits },
                    { name: "Retiradas", valor: -cashFlowStatement.manualWithdrawals },
                    { name: "Despesas", valor: -cashFlowStatement.totalExpenses },
                    { name: "Saldo Final", valor: cashFlowStatement.saldoFinal },
                  ]}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                    <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} />
                    <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} tickFormatter={(v) => `R$${v}`} />
                    <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "8px", fontSize: "12px" }} formatter={(value: number) => [fmt(value), "Valor"]} />
                    <Bar dataKey="valor" radius={[4, 4, 0, 0]}>
                      {[
                        "hsl(var(--muted-foreground))",
                        "hsl(var(--chart-2, 160 60% 45%))",
                        "hsl(var(--primary))",
                        "hsl(var(--destructive))",
                        "hsl(var(--chart-3, 30 80% 55%))",
                        cashFlowStatement.saldoFinal >= 0 ? "hsl(var(--chart-2, 160 60% 45%))" : "hsl(var(--destructive))",
                      ].map((color, i) => (
                        <Cell key={i} fill={color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* === CAIXA === */}
          <TabsContent value="cash" className="space-y-6">
            {/* Channel filter */}
            <div className="flex flex-wrap gap-2">
              {[{ key: "all", label: "Todos" }, { key: "counter", label: "Balcão" }, { key: "delivery", label: "Delivery" }, { key: "dine_in", label: "Mesa" }, { key: "pickup", label: "Retirada" }].map((ch) => (
                <Button
                  key={ch.key}
                  size="sm"
                  variant={cashChannelFilter === ch.key ? "default" : "outline"}
                  className="gap-1.5 text-xs h-8"
                  onClick={() => setCashChannelFilter(ch.key)}
                >
                  {ch.key !== "all" && channelIcons[ch.key]}
                  {ch.label}
                </Button>
              ))}
            </div>

            {/* Payment method filter */}
            <div className="flex flex-wrap gap-2">
              <span className="text-xs text-muted-foreground flex items-center mr-1"><CreditCard className="h-3.5 w-3.5 mr-1" />Pagamento:</span>
              {[{ key: "all", label: "Todos" }, { key: "pix", label: "PIX" }, { key: "cash", label: "Dinheiro" }, { key: "credit_card", label: "Crédito" }, { key: "debit_card", label: "Débito" }].map((pm) => (
                <Button
                  key={pm.key}
                  size="sm"
                  variant={cashPaymentFilter === pm.key ? "default" : "outline"}
                  className="text-xs h-8"
                  onClick={() => setCashPaymentFilter(pm.key)}
                >
                  {pm.label}
                </Button>
              ))}
            </div>

            {/* Summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                    <DollarSign className="h-4 w-4" /> Faturamento
                  </div>
                  <p className="text-2xl font-bold">{fmt(cashSalesTotal)}</p>
                  <p className="text-xs text-muted-foreground">{filteredCashOrders.length} vendas</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                    <TrendingUp className="h-4 w-4" /> Ticket Médio
                  </div>
                  <p className="text-2xl font-bold">{fmt(filteredCashOrders.length > 0 ? cashSalesTotal / filteredCashOrders.length : 0)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-4 pb-3">
                  <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
                    <ArrowDownCircle className="h-4 w-4 text-emerald-500" /> Entradas
                  </div>
                  <p className="text-2xl font-bold text-emerald-600">{fmt(totalEntries)}</p>
                  <div className="text-xs text-muted-foreground space-y-0.5 mt-1">
                    <p>Vendas: {fmt(cashSalesTotal)}</p>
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
                      <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground">Sem turnos no período</TableCell></TableRow>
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
                    if (openRegister) { setShowMovement(true); }
                    else { toast({ title: "Abra o caixa primeiro", description: "É necessário ter um caixa aberto para registrar movimentações.", variant: "destructive" }); }
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> Nova Movimentação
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
                              {item.type === "sale" ? <DollarSign className="h-3.5 w-3.5 text-emerald-500" /> : item.type === "deposit" ? <ArrowDownCircle className="h-3.5 w-3.5 text-emerald-500" /> : item.type === "expense" ? <Receipt className="h-3.5 w-3.5 text-destructive" /> : <ArrowUpCircle className="h-3.5 w-3.5 text-destructive" />}
                              <span className={`text-xs font-medium ${(item.type === "withdrawal" || item.type === "expense") ? "text-destructive" : "text-emerald-600"}`}>
                                {item.type === "sale" ? "Venda" : item.type === "deposit" ? "Entrada" : item.type === "expense" ? "Despesa" : "Saída"}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">{item.category}</TableCell>
                          <TableCell className={`text-right font-medium ${(item.type === "withdrawal" || item.type === "expense") ? "text-destructive" : "text-emerald-600"}`}>
                            {(item.type === "withdrawal" || item.type === "expense") ? "-" : "+"}{fmt(item.amount)}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{item.description}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <CashMovementDialog
        open={showMovement}
        onClose={() => setShowMovement(false)}
        onConfirm={(type, amount, reason, category) => addMovement.mutate({ type, amount, reason, category })}
        isProcessing={addMovement.isPending}
      />

      <ExpenseDialog
        open={showExpense}
        onClose={() => { setShowExpense(false); setEditingExpense(null); }}
        onConfirm={(formData) => {
          if (editingExpense) {
            updateExpense.mutate({ ...formData, id: editingExpense.id });
          } else {
            addExpense.mutate(formData);
          }
        }}
        isProcessing={addExpense.isPending || updateExpense.isPending}
        initialData={editingExpense ? {
          category: editingExpense.category,
          description: editingExpense.description || "",
          amount: Number(editingExpense.amount),
          reference_month: editingExpense.reference_month,
          is_recurring: editingExpense.is_recurring,
        } : null}
      />
    </div>
  );
}

function KPICard({ icon: Icon, title, value, delta, subtitle, color, compareLabel }: {
  icon: React.ElementType; title: string; value: string; delta?: number | null; subtitle?: string; color: string; compareLabel?: string;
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
        <div className={`admin-stat-icon ${c.iconBg}`}><Icon className={`h-4 w-4 ${c.iconColor}`} /></div>
      </CardHeader>
      <CardContent className="relative pb-4 px-4">
        <div className="text-xl font-bold">{value}</div>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          {delta !== undefined && delta !== null && (
            <span className={cn("text-xs font-medium flex items-center gap-0.5", delta >= 0 ? "text-emerald-600" : "text-destructive")}>
              {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(delta).toFixed(1)}%
            </span>
          )}
          {delta !== undefined && delta !== null && compareLabel && (
            <span className="text-[10px] text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded-md">{compareLabel}</span>
          )}
          {subtitle && <span className="text-[11px] text-muted-foreground">{subtitle}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

function CompareCard({ label, current, previous, format: formatType }: {
  label: string; current: number; previous: number; format?: "currency";
}) {
  const delta = previous > 0 ? ((current - previous) / previous) * 100 : null;
  const fmtVal = (v: number) => formatType === "currency" ? fmt(v) : String(v);
  return (
    <div className="rounded-lg border bg-card p-3 space-y-1">
      <p className="text-[11px] text-muted-foreground uppercase tracking-wider">{label}</p>
      <div className="flex items-baseline gap-2">
        <span className="text-lg font-bold">{fmtVal(current)}</span>
        <span className="text-xs text-muted-foreground">vs {fmtVal(previous)}</span>
      </div>
      {delta !== null && (
        <span className={cn("text-xs font-medium flex items-center gap-0.5", delta >= 0 ? "text-emerald-600" : "text-destructive")}>
          {delta >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
          {Math.abs(delta).toFixed(1)}%
        </span>
      )}
    </div>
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

function DRERow({ label, value, bold, header, sub, highlight, negative, note, raw }: {
  label: string; value: number | null; bold?: boolean; header?: boolean; sub?: boolean;
  highlight?: boolean; negative?: boolean; note?: string; raw?: boolean;
}) {
  const fmtCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return (
    <TableRow className={cn(
      highlight && "bg-primary/5",
      header && !highlight && "bg-muted/30",
    )}>
      <TableCell className={cn(
        "py-2",
        bold ? "font-semibold" : "font-normal",
        sub && "pl-6 text-muted-foreground",
        header && "text-xs uppercase tracking-wider",
      )}>
        {label}
      </TableCell>
      <TableCell className={cn(
        "text-right py-2 tabular-nums",
        bold && "font-semibold",
        negative && value !== null && value < 0 && "text-destructive",
        highlight && "font-bold",
      )}>
        {value !== null ? (raw ? String(value) : fmtCurrency(value)) : ""}
      </TableCell>
      <TableCell className="text-right py-2 text-xs text-muted-foreground">
        {note || ""}
      </TableCell>
    </TableRow>
  );
}

function DRESeparator() {
  return (
    <TableRow>
      <TableCell colSpan={3} className="py-1">
        <div className="border-t border-border/40" />
      </TableCell>
    </TableRow>
  );
}

function DRESection({ icon, title, total, positive, negative, children }: {
  icon: React.ReactNode; title: string; total: number; positive?: boolean; negative?: boolean; children?: React.ReactNode;
}) {
  const fmtCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return (
    <div className="border-b border-border/30">
      <div className="flex items-center justify-between px-5 py-2.5 bg-muted/20">
        <span className="text-xs font-semibold uppercase tracking-wider flex items-center gap-2">{icon} {title}</span>
        <span className={cn("text-sm font-bold tabular-nums", positive && "text-emerald-600", negative && total < 0 && "text-destructive")}>
          {fmtCurrency(total)}
        </span>
      </div>
      {children && <div className="px-5 py-1.5 space-y-0.5">{children}</div>}
    </div>
  );
}

function DRELine({ label, value, icon, negative, note }: {
  label: string; value: number; icon?: React.ReactNode; negative?: boolean; note?: string;
}) {
  const fmtCurrency = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return (
    <div className="flex items-center justify-between py-1.5 text-sm">
      <span className="flex items-center gap-2 text-muted-foreground">
        {icon && <span className="opacity-60">{icon}</span>}
        {label}
      </span>
      <div className="flex items-center gap-3">
        <span className={cn("tabular-nums font-medium", negative && value < 0 && "text-destructive")}>
          {fmtCurrency(value)}
        </span>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
    </div>
  );
}

function IndicatorRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold tabular-nums">{value}</span>
    </div>
  );
}
