import { useState, useEffect, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useOrderNotifications } from "@/contexts/OrderNotificationContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Eye, Printer, ClipboardList, LayoutList, Columns3, Clock, ChevronRight, Search, Download, MessageCircle, CalendarIcon, Trash2, Users, ShoppingBag, TrendingUp, QrCode, CreditCard, Banknote, Wallet, HelpCircle, AlertTriangle, CheckCircle2, ShieldAlert, X } from "lucide-react";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PageHeader } from "@/components/admin/PageHeader";
import { EmptyState } from "@/components/admin/EmptyState";
import { printReceipt } from "@/lib/print-receipt";
import { exportOrdersCSV } from "@/lib/export-orders";
import { useThermalPrinter } from "@/contexts/ThermalPrinterContext";
import type { Tables } from "@/integrations/supabase/types";
import { useWhatsAppIntegration } from "@/hooks/useWhatsAppIntegration";
import { invokeWhatsAppSend, isWhatsAppNotConnectedError } from "@/lib/whatsapp-send";
import { renderOrderAutomationMessage } from "@/lib/whatsapp-order-messages";
import { isInHouseOrder } from "@/lib/waiter-guards";
import { PaymentSplitPanel } from "@/components/admin/PaymentSplitPanel";
import { ChargebackEvidenceManager } from "@/components/admin/payments/ChargebackEvidenceManager";
import { getRefundStatus } from "@/lib/refund-status";
import {
  getPaymentChannel,
  isPaidOnline,
  getPaymentMethodLabel,
} from "@/lib/payment-channel";
import {
  isPaid,
  isAwaitingPayment,
  isPaymentFailed,
} from "@/lib/payment-channel";
import { OrdersMetricsPanel } from "@/components/admin/orders/OrdersMetricsPanel";
import { getDisplayOrderNumber } from "@/lib/order-display";

type Order = Tables<"orders">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const withTimeout = <T,>(promise: Promise<T>, ms = 10000): Promise<T> =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Tempo esgotado. Tente novamente.")), ms)),
  ]);

const statusLabels: Record<string, string> = {
  pending: "Pendente", confirmed: "Confirmado", preparing: "Preparando",
  ready: "Pronto", out_for_delivery: "Saiu p/ Entrega", delivered: "Entregue", cancelled: "Cancelado",
};
const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  pending: "outline", confirmed: "secondary", preparing: "default",
  ready: "default", out_for_delivery: "default", delivered: "secondary", cancelled: "destructive",
};
/**
 * Classes adicionais para o Badge de status. Usamos cores específicas (não só
 * o variant default) para que "Entregue" fique claramente verde (sucesso) em
 * vez de cinza neutro, que parece ambíguo na UI.
 */
const statusBadgeClass: Record<string, string> = {
  pending: "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300",
  confirmed: "border-blue-400 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300",
  preparing: "border-orange-400 bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-300",
  ready: "border-emerald-400 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300",
  out_for_delivery: "border-violet-400 bg-violet-50 text-violet-700 dark:bg-violet-950/30 dark:text-violet-300",
  delivered: "border-emerald-500 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300",
  cancelled: "",
};
const statusColors: Record<string, string> = {
  pending: "border-yellow-400 bg-yellow-50 dark:bg-yellow-950/20",
  confirmed: "border-blue-400 bg-blue-50 dark:bg-blue-950/20",
  preparing: "border-orange-400 bg-orange-50 dark:bg-orange-950/20",
  ready: "border-emerald-400 bg-emerald-50 dark:bg-emerald-950/20",
  out_for_delivery: "border-violet-400 bg-violet-50 dark:bg-violet-950/20",
  delivered: "border-muted bg-muted/30",
  cancelled: "border-destructive/40 bg-destructive/5",
};
const statusHeaderColors: Record<string, string> = {
  pending: "bg-yellow-500",
  confirmed: "bg-blue-500",
  preparing: "bg-orange-500",
  ready: "bg-emerald-500",
  out_for_delivery: "bg-violet-500",
  delivered: "bg-muted-foreground/50",
  cancelled: "bg-destructive/70",
};
const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery", pickup: "Retirada", dine_in: "Mesa", counter: "Balcão",
};
const nextStatus: Record<string, string> = {
  pending: "confirmed", confirmed: "preparing", preparing: "ready", ready: "out_for_delivery", out_for_delivery: "delivered",
};

const KANBAN_COLUMNS = ["pending", "confirmed", "preparing", "ready", "out_for_delivery"] as const;

type DatePreset = "today" | "yesterday" | "7d" | "14d" | "30d" | "60d" | "90d" | "max" | "custom";

const datePresetOptions: Array<{ value: DatePreset; label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "yesterday", label: "Ontem" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "14d", label: "Últimos 14 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "60d", label: "Últimos 60 dias" },
  { value: "90d", label: "Últimos 90 dias" },
  { value: "max", label: "Máximo (todo histórico)" },
  { value: "custom", label: "Personalizado…" },
];

/**
 * Resolve um preset para um intervalo {from,to} (inclusivo, com horas no
 * limite) que pode ser aplicado direto via gte/lte em created_at.
 * Retorna `null` para "max" (sem filtro de data).
 */
function resolveDatePreset(
  preset: DatePreset,
  custom?: { from?: Date; to?: Date },
): { from: Date; to: Date } | null {
  const now = new Date();
  const start = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const end = (d: Date) => {
    const x = new Date(d);
    x.setHours(23, 59, 59, 999);
    return x;
  };
  const daysAgo = (n: number) => {
    const x = new Date(now);
    x.setDate(x.getDate() - n);
    return start(x);
  };
  switch (preset) {
    case "today":
      return { from: start(now), to: end(now) };
    case "yesterday": {
      const y = new Date(now);
      y.setDate(y.getDate() - 1);
      return { from: start(y), to: end(y) };
    }
    case "7d":
      return { from: daysAgo(6), to: end(now) };
    case "14d":
      return { from: daysAgo(13), to: end(now) };
    case "30d":
      return { from: daysAgo(29), to: end(now) };
    case "60d":
      return { from: daysAgo(59), to: end(now) };
    case "90d":
      return { from: daysAgo(89), to: end(now) };
    case "max":
      return null;
    case "custom":
      if (custom?.from && custom?.to) {
        return { from: start(custom.from), to: end(custom.to) };
      }
      if (custom?.from) {
        return { from: start(custom.from), to: end(custom.from) };
      }
      return null;
  }
}

function OrdersSkeleton() {
  return (
    <div className="space-y-6">
      <PageHeader title="Pedidos" description="Gerencie os pedidos do seu restaurante">
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-md" />
          <Skeleton className="h-8 w-32 rounded-md" />
        </div>
      </PageHeader>

      <div className="filter-bar">
        <Skeleton className="h-9 flex-1 min-w-[200px] max-w-xs rounded-md" />
        <Skeleton className="h-9 w-40 rounded-md" />
        <Skeleton className="h-9 w-40 rounded-md" />
        <Skeleton className="h-9 w-40 rounded-md" />
      </div>

      <Card className="border-border/40">
        <div className="p-4 space-y-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="grid grid-cols-[72px_minmax(0,1fr)_120px_110px] items-center gap-4 rounded-md border border-border/50 px-3 py-3">
              <Skeleton className="h-4 w-14 rounded-md" />
              <div className="space-y-2">
                <Skeleton className="h-4 w-40 rounded-md" />
                <Skeleton className="h-3 w-28 rounded-md" />
              </div>
              <Skeleton className="h-6 w-24 rounded-md" />
              <Skeleton className="h-8 w-full rounded-md" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function getElapsedMinutes(dateStr: string): number {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
}

function formatElapsed(mins: number): string {
  if (mins < 1) return "agora";
  if (mins < 60) return `${mins}min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h${m}min` : `${h}h`;
}

const paymentMethodConfig: Record<string, { icon: any; bg: string; color: string; label: string }> = {
  pix: { icon: QrCode, bg: "bg-emerald-100", color: "text-emerald-700", label: "PIX" },
  credit_card: { icon: CreditCard, bg: "bg-blue-100", color: "text-blue-700", label: "Cartão de Crédito" },
  debit_card: { icon: CreditCard, bg: "bg-sky-100", color: "text-sky-700", label: "Cartão de Débito" },
  cash: { icon: Banknote, bg: "bg-gray-100", color: "text-gray-700", label: "Dinheiro" },
  other: { icon: Wallet, bg: "bg-violet-100", color: "text-violet-700", label: "Outro" },
};

function PaymentMethodIcon({ method, size = "sm" }: { method: string | null | undefined; size?: "sm" | "md" }) {
  const cfg = method ? paymentMethodConfig[method] : null;
  const Icon = cfg?.icon || HelpCircle;
  const bg = cfg?.bg || "bg-muted";
  const color = cfg?.color || "text-muted-foreground";
  const label = cfg?.label || "Não definido";
  const dim = size === "md" ? "h-6 w-6" : "h-5 w-5";
  const iconDim = size === "md" ? "h-3.5 w-3.5" : "h-3 w-3";
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full ${dim} ${bg} ${color} shrink-0`}
      title={label}
      aria-label={label}
    >
      <Icon className={iconDim} />
    </span>
  );
}

/**
 * Badge compacto que mostra o status do pagamento do pedido. Usa os helpers de
 * `payment-channel.ts` para garantir semântica consistente com Checkout/CRM/POS.
 * - Pago (online/offline) → verde
 * - Aguardando → amarelo
 * - Falhou/expirado → vermelho
 * - A combinar (sem método) → cinza
 */
function PaymentStatusBadge({ order }: { order: Order }) {
  if (isPaid(order)) {
    const channel = isPaidOnline(order) ? "online" : "offline";
    return (
      <Badge
        variant="outline"
        className="text-[9px] h-4 px-1.5 font-medium border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400"
        title={`Pagamento confirmado (${channel})`}
      >
        ✓ Pago {channel === "online" ? "online" : "offline"}
      </Badge>
    );
  }
  if (isAwaitingPayment(order)) {
    return (
      <Badge
        variant="outline"
        className="text-[9px] h-4 px-1.5 font-medium border-amber-300 bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
        title="Aguardando confirmação do pagamento"
      >
        ⧗ Aguardando
      </Badge>
    );
  }
  if (isPaymentFailed(order)) {
    return (
      <Badge
        variant="outline"
        className="text-[9px] h-4 px-1.5 font-medium border-red-300 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400"
        title="Pagamento falhou ou expirou"
      >
        ✕ Falhou
      </Badge>
    );
  }
  if (!order.payment_method) {
    return (
      <Badge
        variant="outline"
        className="text-[9px] h-4 px-1.5 font-normal text-muted-foreground"
        title="Forma de pagamento ainda não definida"
      >
        A combinar
      </Badge>
    );
  }
  return null;
}

function KanbanCard({ order, onView, onAdvance, isPending }: {
  order: Order; onView: () => void; onAdvance?: () => void; isPending: boolean;
}) {
  const items = (order.items as any[]) || [];
  const next = nextStatus[order.status];
  const elapsed = getElapsedMinutes(order.created_at);
  const isUrgent = order.status === "pending" && elapsed >= 10;

  return (
    <div className={`rounded-lg border-2 p-3 space-y-2 transition-all hover:shadow-md ${statusColors[order.status]} ${isUrgent ? "!border-destructive ring-2 ring-destructive/20 animate-pulse" : ""}`}>
      <div className="flex items-center justify-between">
        <span className="font-bold text-sm flex items-center gap-1.5"><PaymentMethodIcon method={order.payment_method} />#{getDisplayOrderNumber(order)}</span>
        <span className={`text-xs flex items-center gap-1 ${isUrgent ? "text-destructive font-semibold" : "text-muted-foreground"}`}>
          <Clock className="h-3 w-3" />
          {formatElapsed(elapsed)}
        </span>
      </div>
      <PaymentStatusBadge order={order} />
      {(order.customer_name || order.table_number) && (
        <p className="text-sm font-medium truncate">
          {order.customer_name || "—"}
          {order.table_number ? ` · Mesa ${order.table_number}` : ""}
        </p>
      )}
      {/* Scheduled badge */}
      {(order as any).scheduled_date && (
        <Badge variant="outline" className="text-[10px] h-5 border-primary/30 text-primary">
          📅 {(order as any).scheduled_date} {(order as any).scheduled_time || ""}
        </Badge>
      )}
      <div className="space-y-0.5">
        {items.slice(0, 3).map((item: any, idx: number) => (
          <p key={`${item.product_id || item.name || "i"}-${idx}`} className="text-xs text-muted-foreground truncate">{item.quantity}x {item.name}</p>
        ))}
        {items.length > 3 && <p className="text-xs text-muted-foreground">+{items.length - 3} mais...</p>}
      </div>
      <div className="flex items-center justify-between pt-1">
        <span className="font-bold text-sm text-primary">{fmt(Number(order.total_amount))}</span>
        <Badge variant="outline" className="text-[10px] h-5">{orderTypeLabels[order.order_type]}</Badge>
      </div>
      <div className="flex gap-1.5 pt-1">
        <Button variant="outline" size="sm" className="flex-1 h-7 text-xs" onClick={onView}>
          <Eye className="h-3 w-3 mr-1" /> Ver
        </Button>
        {next && (
          <Button size="sm" className="flex-1 h-7 text-xs" onClick={onAdvance} disabled={isPending}>
            {statusLabels[next]} <ChevronRight className="h-3 w-3 ml-1" />
          </Button>
        )}
      </div>
    </div>
  );
}

function openWhatsApp(phone: string | null | undefined, orderNumber: number) {
  if (!phone) return;
  const clean = phone.replace(/\D/g, "");
  const num = clean.startsWith("55") ? clean : `55${clean}`;
  const msg = encodeURIComponent(`Olá! Sobre o pedido #${orderNumber}, como posso ajudar?`);
  window.open(`https://wa.me/${num}?text=${msg}`, "_blank");
}

function openWhatsAppForOrder(order: Order) {
  openWhatsApp(order.customer_phone, getDisplayOrderNumber(order) as number);
}

export default function Orders() {
  const navigate = useNavigate();
  const { restaurant, isLoading: loadingRestaurant } = useRestaurant();
  const { user, session, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { clearNotifications } = useOrderNotifications();
  const { isConnected: thermalConnected, printOrder: thermalPrint } = useThermalPrinter();
  const { canSendMessages } = useWhatsAppIntegration();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  // Filtro de período: preset ativo + range customizado quando preset === "custom"
  const [datePreset, setDatePreset] = useState<DatePreset>("30d");
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date }>({});
  const dateRange = resolveDatePreset(datePreset, customRange);
  const [selected, setSelected] = useState<Order | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [deleteTarget, setDeleteTarget] = useState<Order | null>(null);
  const [evidenceTarget, setEvidenceTarget] = useState<Order | null>(null);
  const [updatingOrderIds, setUpdatingOrderIds] = useState<string[]>([]);
  const [deletingOrderIds, setDeletingOrderIds] = useState<string[]>([]);
  const [driverDialogOrder, setDriverDialogOrder] = useState<Order | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string>("");
  const isAuthReady = !!user && !!session && !authLoading;

  // Fetch active drivers for assignment
  const { data: activeDrivers = [] } = useQuery({
    queryKey: ["delivery-drivers-active", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("delivery_drivers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!restaurant?.id && isAuthReady,
  });

  // Fetch ALL drivers (including inactive) for order detail display
  const { data: allDrivers = [] } = useQuery({
    queryKey: ["delivery-drivers-all", restaurant?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("delivery_drivers")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!restaurant?.id && isAuthReady,
  });

  const selectedPhone = selected?.customer_phone || null;
  const customerSummary = useQuery({
    queryKey: ["order-customer-summary", restaurant?.id, selectedPhone],
    enabled: !!restaurant && !!selectedPhone && isAuthReady,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("total_amount, created_at, status")
        .eq("restaurant_id", restaurant!.id)
        .eq("customer_phone", selectedPhone!)
        .in("status", ["confirmed", "preparing", "ready", "out_for_delivery", "delivered"])
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (!data || data.length === 0) return null;
      const totalSpent = data.reduce((s, o) => s + (o.total_amount || 0), 0);
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const lastDate = new Date(data[0].created_at);
      let status: "new" | "active" | "inactive" = "active";
      if (data.length === 1) status = "new";
      else if (lastDate < thirtyDaysAgo) status = "inactive";
      return {
        totalOrders: data.length,
        totalSpent,
        avgTicket: totalSpent / data.length,
        lastOrder: data[0].created_at,
        status,
      };
    },
    staleTime: 1000 * 60 * 2,
  });

  // Histórico de tentativas de pagamento por cartão (Mercado Pago)
  const cardAttempts = useQuery({
    queryKey: ["card-payment-attempts", selected?.id],
    enabled: !!selected?.id && isAuthReady && selected?.payment_method === "credit_card",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("card_payment_attempts")
        .select("*")
        .eq("order_id", selected!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data || [];
    },
    staleTime: 1000 * 30,
  });

  const handlePrint = useCallback((order: Order) => {
    if (thermalConnected) {
      thermalPrint(order as any, restaurant?.name).catch(() => {
        printReceipt(order as any, restaurant?.name);
      });
    } else {
      printReceipt(order as any, restaurant?.name);
    }
  }, [thermalConnected, thermalPrint, restaurant?.name]);

  const getErrorMessage = useCallback((error: unknown) => {
    if (error instanceof Error) return error.message;
    return "Ocorreu um erro inesperado.";
  }, []);

  const ensureActiveSession = useCallback(async () => {
    if (session?.user) return session;

    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session?.user) {
      throw new Error("Sua sessão expirou. Entre novamente para continuar.");
    }

    return data.session;
  }, [session]);

  const isOrderBusy = useCallback((orderId: string) => {
    return updatingOrderIds.includes(orderId) || deletingOrderIds.includes(orderId);
  }, [deletingOrderIds, updatingOrderIds]);

  useEffect(() => { clearNotifications(); }, [clearNotifications]);

  const { data: orders = [], isLoading } = useQuery({
    queryKey: [
      "admin-orders",
      restaurant?.id,
      user?.id,
      statusFilter,
      typeFilter,
      datePreset,
      dateRange?.from?.toISOString() ?? null,
      dateRange?.to?.toISOString() ?? null,
    ],
    queryFn: async () => {
      await ensureActiveSession();

      // Sem filtro de data ("Máximo") usamos um teto maior para não cortar
      // o histórico; com filtro mantemos um limite alto mas seguro.
      let q = supabase
        .from("orders")
        .select("*")
        .eq("restaurant_id", restaurant!.id)
        .order("created_at", { ascending: false })
        .limit(dateRange ? 1000 : 2000);
      if (dateRange) {
        q = q.gte("created_at", dateRange.from.toISOString())
             .lte("created_at", dateRange.to.toISOString());
      }
      if (statusFilter !== "all") q = q.eq("status", statusFilter as any);
      if (typeFilter !== "all") q = q.eq("order_type", typeFilter as any);
      const { data, error } = await q;
      if (error) throw error;
      return data as Order[];
    },
    enabled: !!restaurant && isAuthReady,
  });

  // Total histórico do restaurante (toda a vida) — usa head:true para não baixar linhas.
  const { data: lifetimeTotal } = useQuery({
    queryKey: ["orders-lifetime-count", restaurant?.id],
    enabled: !!restaurant && isAuthReady,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("orders")
        .select("*", { count: "exact", head: true })
        .eq("restaurant_id", restaurant!.id);
      if (error) throw error;
      return count ?? 0;
    },
    staleTime: 5 * 60 * 1000,
  });

  const filteredOrders = orders.filter((o) => {
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = o.customer_name?.toLowerCase().includes(q);
      const matchPhone = o.customer_phone?.includes(q);
      const matchNumber =
        String(o.order_number).includes(q) ||
        String((o as any).display_number ?? "").includes(q);
      if (!matchName && !matchPhone && !matchNumber) return false;
    }
    return true;
  });

  const handleStatusChange = (orderId: string, newStatus: string, order?: Order) => {
    const targetOrder = order || orders.find((o) => o.id === orderId);
    if (newStatus === "out_for_delivery" && targetOrder?.order_type === "delivery" && activeDrivers.length > 0) {
      setDriverDialogOrder(targetOrder);
      setSelectedDriverId("");
      return;
    }
    updateStatus.mutate({ id: orderId, status: newStatus });
  };

  const confirmDriverAndAdvance = () => {
    if (!driverDialogOrder) return;
    updateStatus.mutate({ id: driverDialogOrder.id, status: "out_for_delivery", driverId: selectedDriverId || null });
    setDriverDialogOrder(null);
    setSelectedDriverId("");
  };

  const updateStatus = useMutation({
    mutationFn: async ({ id, status, driverId }: { id: string; status: string; driverId?: string | null }) => {
      await ensureActiveSession();
      if (!restaurant) throw new Error("Restaurante não encontrado.");

      const updatePayload: any = { status: status as any };
      if (driverId !== undefined) {
        updatePayload.driver_id = driverId;
      }

      const result = await withTimeout(
        Promise.resolve(
          supabase
            .from("orders")
            .update(updatePayload)
            .eq("id", id)
            .eq("restaurant_id", restaurant.id)
            .select("*")
        )
      );

      if (result.error) throw result.error;

      const updatedOrder = result.data?.[0] as Order | undefined;
      if (!updatedOrder) {
        throw new Error("Não foi possível confirmar a atualização do pedido.");
      }

      return updatedOrder;
    },
    retry: 0,
    onMutate: ({ id }) => {
      setUpdatingOrderIds((current) => current.includes(id) ? current : [...current, id]);
    },
    onSuccess: async (updatedOrder) => {
      toast({ title: "Status atualizado!" });
      if (selected?.id === updatedOrder.id) {
        setSelected(updatedOrder);
      }

      // Auto-dispatch WhatsApp message for status updates when outbound is connected.
      // Pedidos de mesa (dine_in) e balcão (counter) — incluindo TODOS os pedidos
      // criados pelo modo garçom — não recebem automação: o cliente está no
      // estabelecimento e é atendido presencialmente.
      if (isInHouseOrder(updatedOrder.order_type)) {
        console.info("[WhatsApp][status_update] pedido presencial; envio ignorado", {
          orderId: updatedOrder.id,
          orderType: updatedOrder.order_type,
        });
      } else if (canSendMessages && updatedOrder.customer_phone && restaurant) {
        try {
          console.info("[WhatsApp][status_update] tentando enviar atualização", {
            orderId: updatedOrder.id,
            status: updatedOrder.status,
            restaurantId: restaurant.id,
          });

          const { data: automations } = await supabase
            .from("campaign_automations")
            .select("*")
            .eq("restaurant_id", restaurant.id)
            .eq("trigger_type", "status_update")
            .eq("is_active", true)
            .limit(1);

          const automation = automations?.[0];
          const { message, sourceId } = renderOrderAutomationMessage({
            triggerType: "status_update",
            order: updatedOrder,
            restaurant,
            automation: automation ?? null,
          });

          const automationImage = (automation as any)?.image_url ?? null;
          await invokeWhatsAppSend({
            restaurant_id: restaurant.id,
            to_phone: updatedOrder.customer_phone,
            customer_name: updatedOrder.customer_name,
            message: automationImage ? null : message,
            image_url: automationImage,
            caption: automationImage ? message : null,
            message_type: "automation",
            source_id: sourceId,
            order_id: updatedOrder.id,
          });

          console.info("[WhatsApp][status_update] atualização enviada", {
            orderId: updatedOrder.id,
            status: updatedOrder.status,
            automationId: sourceId,
          });
        } catch (e) {
          if (isWhatsAppNotConnectedError(e)) {
            console.info("[WhatsApp][status_update] integração desconectada; envio ignorado", {
              orderId: updatedOrder.id,
              status: updatedOrder.status,
            });
          } else {
            console.error("[WhatsApp][status_update] falha ao enviar atualização", {
              orderId: updatedOrder.id,
              status: updatedOrder.status,
              error: e,
            });
          }
        }
      } else if (!updatedOrder.customer_phone) {
        console.warn("[WhatsApp][status_update] pedido sem telefone; envio ignorado", {
          orderId: updatedOrder.id,
        });
      } else if (!canSendMessages) {
        console.warn("[WhatsApp][status_update] sessão Z-API desconectada; envio ignorado", {
          orderId: updatedOrder.id,
        });
      }
    },
    onError: (error) => {
      toast({ title: "Erro ao atualizar status", description: getErrorMessage(error), variant: "destructive" });
    },
    onSettled: (_data, _error, variables) => {
      setUpdatingOrderIds((current) => current.filter((orderId) => orderId !== variables.id));
      void qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
  });

  const deleteOrder = useMutation({
    mutationFn: async (order: Order) => {
      await ensureActiveSession();
      if (!restaurant) throw new Error("Restaurante não encontrado.");

      const result = await withTimeout(
        Promise.resolve(
          supabase
            .from("orders")
            .delete()
            .eq("id", order.id)
            .eq("restaurant_id", restaurant.id)
            .select("id")
        )
      );

      if (result.error) throw result.error;
      if (!result.data?.length) {
        throw new Error("Não foi possível excluir este pedido.");
      }

      return order;
    },
    retry: 0,
    onMutate: (order) => {
      setDeletingOrderIds((current) => current.includes(order.id) ? current : [...current, order.id]);
    },
    onSuccess: (order) => {
      toast({ title: "Pedido excluído!" });
      if (selected?.id === order.id) {
        setSelected(null);
      }
      setDeleteTarget(null);
    },
    onError: (error) => {
      toast({ title: "Erro ao excluir pedido", description: getErrorMessage(error), variant: "destructive" });
    },
    onSettled: (_data, _error, order) => {
      setDeletingOrderIds((current) => current.filter((orderId) => orderId !== order.id));
      void qc.invalidateQueries({ queryKey: ["admin-orders"] });
    },
  });

  if (authLoading || loadingRestaurant || isLoading) return <OrdersSkeleton />;

  if (!isAuthReady) {
    return (
      <div className="space-y-6">
        <PageHeader title="Pedidos" />
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Sessão indisponível" description="Faça login novamente para gerenciar os pedidos." />
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="space-y-6">
        <PageHeader title="Pedidos" />
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Restaurante não configurado" description='Configure seu restaurante primeiro em "Configurações".' />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Pedidos" description="Gerencie os pedidos do seu restaurante">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => exportOrdersCSV(filteredOrders)} className="h-8">
            <Download className="h-4 w-4 mr-1" /> Exportar
          </Button>
          <div className="flex items-center border rounded-lg overflow-hidden">
            <Button variant={viewMode === "table" ? "default" : "ghost"} size="sm" className="rounded-none h-8 px-3" onClick={() => setViewMode("table")}>
              <LayoutList className="h-4 w-4 mr-1" /> Tabela
            </Button>
            <Button variant={viewMode === "kanban" ? "default" : "ghost"} size="sm" className="rounded-none h-8 px-3" onClick={() => setViewMode("kanban")}>
              <Columns3 className="h-4 w-4 mr-1" /> Kanban
            </Button>
          </div>
        </div>
      </PageHeader>

      <OrdersMetricsPanel orders={filteredOrders} lifetimeTotal={lifetimeTotal} />

      <div className="filter-bar">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground transition-colors" />
          <Input
            placeholder="Buscar por nome, telefone ou nº..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9"
          />
        </div>
        {/* Filtro de período: presets + range customizado */}
        <Select value={datePreset} onValueChange={(v) => setDatePreset(v as DatePreset)}>
          <SelectTrigger className="w-[180px] h-9">
            <CalendarIcon className="h-3.5 w-3.5 mr-1 text-muted-foreground" />
            <SelectValue placeholder="Período" />
          </SelectTrigger>
          <SelectContent>
            {datePresetOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {datePreset === "custom" && (
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className={cn(
                  "h-9 px-3 text-xs font-normal justify-start",
                  !customRange.from && "text-muted-foreground",
                )}
              >
                <CalendarIcon className="h-3.5 w-3.5 mr-1.5" />
                {customRange.from && customRange.to
                  ? `${format(customRange.from, "dd/MM/yyyy", { locale: ptBR })} → ${format(customRange.to, "dd/MM/yyyy", { locale: ptBR })}`
                  : customRange.from
                  ? `${format(customRange.from, "dd/MM/yyyy", { locale: ptBR })} → …`
                  : "Selecionar intervalo"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <CalendarPicker
                mode="range"
                numberOfMonths={2}
                selected={
                  customRange.from || customRange.to
                    ? { from: customRange.from, to: customRange.to }
                    : undefined
                }
                onSelect={(range) =>
                  setCustomRange({ from: range?.from, to: range?.to })
                }
                disabled={(d) => d > new Date()}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
        )}
        {viewMode === "table" && (
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40 h-9"><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              {Object.entries(statusLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-40 h-9"><SelectValue placeholder="Tipo" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            {Object.entries(orderTypeLabels).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        {(searchQuery ||
          datePreset !== "30d" ||
          statusFilter !== "all" ||
          typeFilter !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchQuery("");
              setDatePreset("30d");
              setCustomRange({});
              setStatusFilter("all");
              setTypeFilter("all");
            }}
            className="h-9 text-xs"
          >
            <X className="h-3.5 w-3.5 mr-1" /> Limpar filtros
          </Button>
        )}
      </div>

      {filteredOrders.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-8 w-8" />} title="Nenhum pedido encontrado" description="Quando seus clientes fizerem pedidos, eles aparecerão aqui." />
      ) : viewMode === "table" ? (
        <Card className="border-border/40">
          <div className="w-full overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-xs">#</TableHead>
                  <TableHead className="text-xs">Cliente</TableHead>
                  <TableHead className="text-xs hidden md:table-cell">Tipo</TableHead>
                  <TableHead className="text-xs">Total</TableHead>
                  <TableHead className="text-xs">Status</TableHead>
                  <TableHead className="text-xs hidden sm:table-cell">Data</TableHead>
                  <TableHead className="text-xs text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredOrders.map((o) => {
                  const deletingThisOrder = deletingOrderIds.includes(o.id);
                  const refund = getRefundStatus(o);

                  return (
                    <TableRow key={o.id} className="admin-table-row">
                      <TableCell className="font-medium text-sm">
                        <span className="inline-flex items-center gap-2">
                          <PaymentMethodIcon method={o.payment_method} />#{getDisplayOrderNumber(o)}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col gap-0.5">
                          <span>{o.customer_name || "—"}{o.table_number ? ` (Mesa ${o.table_number})` : ""}</span>
                          {/* Tipo agora visível também no mobile, reforçando a unificação dos canais */}
                          <Badge variant="outline" className="md:hidden w-fit text-[9px] h-4 px-1.5 font-normal">
                            {orderTypeLabels[o.order_type]}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell className="hidden md:table-cell"><Badge variant="outline" className="text-[10px] font-normal">{orderTypeLabels[o.order_type]}</Badge></TableCell>
                      <TableCell className="text-sm">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium">{fmt(Number(o.total_amount))}</span>
                          <PaymentStatusBadge order={o} />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col items-start gap-1">
                          <Select
                            value={o.status}
                            onValueChange={(newStatus) => handleStatusChange(o.id, newStatus, o)}
                            disabled={isOrderBusy(o.id)}
                          >
                            <SelectTrigger className="h-7 w-[130px] text-xs border-none bg-transparent px-1 gap-1 shadow-none">
                              <span className={`status-dot status-dot-${o.status}`} />
                              {statusLabels[o.status]}
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(statusLabels).map(([key, label]) => (
                                <SelectItem key={key} value={key} className="text-xs">
                                  <span className={`status-dot status-dot-${key}`} />
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {refund && (
                            <Badge variant={refund.tone} className="h-4 text-[9px] px-1.5 font-normal" title={refund.description}>
                              ↩ {refund.label}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground hidden sm:table-cell">{format(new Date(o.created_at), "dd/MM HH:mm", { locale: ptBR })}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-0.5">
                          <Button variant="ghost" size="icon" className="h-8 w-8 opacity-70 hover:opacity-100" onClick={() => setSelected(o)}><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 opacity-70 hover:opacity-100" onClick={() => handlePrint(o)}><Printer className="h-4 w-4" /></Button>
                          {o.customer_phone && (
                            <>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600 opacity-70 hover:opacity-100" disabled={!canSendMessages} onClick={() => openWhatsAppForOrder(o)}>
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-primary opacity-70 hover:opacity-100" title="Ver no CRM" onClick={() => navigate(`/admin/crm?phone=${encodeURIComponent(o.customer_phone!)}`)}>
                                <Users className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive opacity-70 hover:opacity-100"
                            onClick={() => setDeleteTarget(o)}
                            disabled={isOrderBusy(o.id)}
                          >
                            {deletingThisOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {KANBAN_COLUMNS.map((status) => {
            const columnOrders = filteredOrders.filter((o) => o.status === status);
            return (
              <div key={status} className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className={`h-3 w-3 rounded-full ${statusHeaderColors[status]}`} />
                  <h3 className="font-semibold text-sm">{statusLabels[status]}</h3>
                  <Badge variant="secondary" className="text-xs h-5 min-w-5 justify-center">{columnOrders.length}</Badge>
                </div>
                <ScrollArea className="h-[calc(100vh-320px)]">
                  <div className="space-y-2 pr-2">
                    {columnOrders.length === 0 ? (
                      <div className="rounded-lg border-2 border-dashed p-6 text-center text-xs text-muted-foreground">Nenhum pedido</div>
                    ) : columnOrders.map((order) => (
                      <KanbanCard
                        key={order.id}
                        order={order}
                        onView={() => setSelected(order)}
                        onAdvance={nextStatus[order.status] ? () => handleStatusChange(order.id, nextStatus[order.status], order) : undefined}
                        isPending={isOrderBusy(order.id)}
                      />
                    ))}
                  </div>
                </ScrollArea>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-md max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
          {selected && (
            <>
              <DialogHeader className="px-6 pt-6 pb-3 border-b shrink-0">
                <DialogTitle className="flex items-center justify-between">
                  <span className="flex items-center gap-2"><PaymentMethodIcon method={selected.payment_method} size="md" />Pedido #{getDisplayOrderNumber(selected)}</span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handlePrint(selected)}>
                      <Printer className="h-4 w-4" />
                    </Button>
                    {selected.customer_phone && (
                      <>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-emerald-600" disabled={!canSendMessages} onClick={() => openWhatsAppForOrder(selected)}>
                          <MessageCircle className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" title="Ver no CRM" onClick={() => { setSelected(null); navigate(`/admin/crm?phone=${encodeURIComponent(selected.customer_phone!)}`) }}>
                          <Users className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-3 px-6 py-4 overflow-y-auto flex-1 min-h-0">
                {/* Banner de destaque: cartão recusado / em análise */}
                {selected.payment_method === "credit_card" && cardAttempts.data && cardAttempts.data.length > 0 && (() => {
                  const last = cardAttempts.data[0] as any;
                  const isApproved = last.status === "approved";
                  const isPending = ["in_process", "pending", "authorized"].includes(last.status);
                  if (isApproved) return null;
                  const reason = last.status_detail_pt || last.error_message || last.status_detail || "Pagamento não autorizado";
                  const pd = (selected.payment_details as any) || {};
                  const isAntifraud = !!pd.antifraud_reproved;
                  return (
                    <div className={`rounded-lg border p-3 flex gap-2 ${
                      isPending
                        ? "bg-amber-500/10 border-amber-300 text-amber-900"
                        : isAntifraud
                        ? "bg-amber-500/10 border-amber-300 text-amber-900"
                        : "bg-red-500/10 border-red-300 text-red-900"
                    }`}>
                      {isAntifraud ? (
                        <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                      )}
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs font-semibold">
                          {isPending
                            ? "Pagamento em análise"
                            : isAntifraud
                            ? "Recusado pela análise de segurança (antifraude)"
                            : "Pagamento com cartão recusado"}
                        </p>
                        <p className="text-xs leading-snug">{reason}</p>
                        {isAntifraud && (
                          <p className="text-[10px] leading-snug opacity-80">
                            O cartão é válido — a transação foi sinalizada como suspeita pelo motor antifraude da Pagar.me.
                            Não é um erro do sistema. Comum em valores baixos, primeiros pedidos ou self-purchase.
                            {pd.antifraud_score != null && <> Score: <strong>{pd.antifraud_score}</strong>.</>}
                          </p>
                        )}
                        {(last.payment_method_id || last.last_four || last.installments) && (
                          <p className="text-[10px] opacity-80">
                            {last.payment_method_id?.toUpperCase()}
                            {last.last_four ? ` •••• ${last.last_four}` : ""}
                            {last.installments ? ` · ${last.installments}x` : ""}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {(() => {
                  const refund = getRefundStatus(selected);
                  if (!refund) return null;
                  return (
                    <div className={`rounded-lg border p-3 flex items-start gap-2 ${refund.className}`}>
                      <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-semibold">Status do reembolso</p>
                          <Badge variant={refund.tone} className="text-[10px] h-5">{refund.label}</Badge>
                        </div>
                        <p className="text-[11px] leading-snug opacity-90">{refund.description}</p>
                        {refund.occurredAt && (
                          <p className="text-[10px] opacity-75">
                            Atualizado em {format(new Date(refund.occurredAt), "dd/MM/yyyy HH:mm", { locale: ptBR })}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Status</span>
                  <Badge
                    variant={selected.status === "cancelled" ? "destructive" : "outline"}
                    className={selected.status === "cancelled" ? "" : statusBadgeClass[selected.status]}
                  >
                    {statusLabels[selected.status]}
                  </Badge>
                </div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Tipo</span><span>{orderTypeLabels[selected.order_type]}</span></div>
                {selected.customer_name && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Cliente</span><span>{selected.customer_name}</span></div>}
                {selected.customer_phone && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Telefone</span><span>{selected.customer_phone}</span></div>}
                {selected.table_number && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Mesa</span><span>{selected.table_number}</span></div>}
                {selected.delivery_address && <div className="flex justify-between text-sm"><span className="text-muted-foreground">Endereço</span><span className="text-right max-w-[200px]">{selected.delivery_address}</span></div>}

                {/* Pagamento — método + canal padronizados via helper. */}
                {selected.payment_method && (
                  <div className="flex justify-between text-sm gap-3">
                    <span className="text-muted-foreground">Pagamento</span>
                    <span className="text-right">
                      <span className="font-medium">{getPaymentMethodLabel(selected)}</span>
                      {isPaidOnline(selected) && (
                        <Badge variant="default" className="ml-2 text-[10px] bg-green-100 text-green-800 border-green-200">
                          Pago online
                        </Badge>
                      )}
                    </span>
                  </div>
                )}

                {/* Pagamento na entrega — destaque do troco quando dinheiro */}
                {selected.payment_method === "cash" && (() => {
                  const pd = (selected.payment_details as any) || {};
                  if (pd.needs_change && pd.change_for) {
                    return (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs space-y-0.5">
                        <p className="font-semibold text-amber-900">💵 Troco para {fmt(Number(pd.change_for))}</p>
                        <p className="text-amber-800">Devolver: <strong>{fmt(Number(pd.change_amount || 0))}</strong></p>
                      </div>
                    );
                  }
                  return (
                    <div className="rounded-lg border border-muted bg-muted/30 p-2.5 text-xs">
                      💵 Dinheiro — sem troco
                    </div>
                  );
                })()}

                {/* Pagamento "outro" — exibe o que o cliente combinou */}
                {selected.payment_method === "other" && (() => {
                  const pd = (selected.payment_details as any) || {};
                  const note = pd.customer_note as string | null | undefined;
                  const customLabel = pd.custom_payment_label as string | null | undefined;
                  return (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs space-y-0.5">
                      <p className="font-semibold text-amber-900">
                        💬 Outro método{customLabel ? ` — ${customLabel}` : ""}
                      </p>
                      <p className="text-amber-800">
                        {note ? <>Cliente informou: <strong>{note}</strong></> : "Sem detalhes informados pelo cliente."}
                      </p>
                    </div>
                  );
                })()}

                {(selected as any).driver_id && (() => {
                  const driver = allDrivers.find((d) => d.id === (selected as any).driver_id);
                  return driver ? (
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground">Entregador</span>
                      <Badge variant="secondary" className="text-xs">{driver.name}{!driver.is_active ? " (inativo)" : ""}</Badge>
                    </div>
                  ) : null;
                })()}

                {/* Mini CRM Summary */}
                {selected.customer_phone && customerSummary.data && (
                  <div
                    className="rounded-lg border bg-muted/30 p-3 space-y-2 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => { setSelected(null); navigate(`/admin/crm?phone=${encodeURIComponent(selected.customer_phone!)}`) }}
                    title="Clique para abrir o perfil completo no CRM"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        <span className="text-xs font-semibold">Resumo do Cliente</span>
                      </div>
                      <Badge variant="outline" className={`text-[10px] ${
                        customerSummary.data.status === "active" ? "bg-emerald-500/10 text-emerald-700 border-emerald-200" :
                        customerSummary.data.status === "new" ? "bg-blue-500/10 text-blue-700 border-blue-200" :
                        "bg-red-500/10 text-red-700 border-red-200"
                      }`}>
                        {customerSummary.data.status === "active" ? "Ativo" : customerSummary.data.status === "new" ? "Novo" : "Inativo"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="text-center">
                        <p className="text-[10px] text-muted-foreground">Pedidos</p>
                        <p className="text-sm font-bold">{customerSummary.data.totalOrders}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[10px] text-muted-foreground">Total Gasto</p>
                        <p className="text-sm font-bold">{fmt(customerSummary.data.totalSpent)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[10px] text-muted-foreground">Ticket Médio</p>
                        <p className="text-sm font-bold">{fmt(customerSummary.data.avgTicket)}</p>
                      </div>
                    </div>
                    <p className="text-[10px] text-muted-foreground text-center">
                      Última compra: {format(new Date(customerSummary.data.lastOrder), "dd/MM/yyyy", { locale: ptBR })} · Clique para ver perfil completo
                    </p>
                  </div>
                )}

                {/* Histórico de tentativas de pagamento por cartão */}
                {selected.payment_method === "credit_card" && cardAttempts.data && cardAttempts.data.length > 0 && (
                  <div className="rounded-lg border bg-muted/20 p-3 space-y-2">
                    <div className="flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5 text-primary" />
                      <span className="text-xs font-semibold">
                        Tentativas de pagamento ({cardAttempts.data.length})
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {cardAttempts.data.map((att: any) => {
                        const isApproved = att.status === "approved";
                        const isPending = att.status === "in_process" || att.status === "pending" || att.status === "authorized";
                        const isError = att.status === "error";
                        const badgeClass = isApproved
                          ? "bg-emerald-500/10 text-emerald-700 border-emerald-200"
                          : isPending
                          ? "bg-amber-500/10 text-amber-700 border-amber-200"
                          : "bg-red-500/10 text-red-700 border-red-200";
                        const statusLabel = isApproved
                          ? "Aprovado"
                          : isPending
                          ? "Em análise"
                          : isError
                          ? "Erro"
                          : "Recusado";
                        return (
                          <div key={att.id} className="rounded border bg-background p-2 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] text-muted-foreground">
                                {format(new Date(att.created_at), "dd/MM HH:mm:ss", { locale: ptBR })}
                              </span>
                              <Badge variant="outline" className={`text-[10px] h-5 ${badgeClass}`}>
                                {statusLabel}
                              </Badge>
                            </div>
                            <p className="text-xs leading-snug">
                              {att.status_detail_pt || att.error_message || att.status_detail || "—"}
                            </p>
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
                              {att.payment_method_id && <span>{att.payment_method_id.toUpperCase()}</span>}
                              {att.last_four && <span>•••• {att.last_four}</span>}
                              {att.installments && <span>{att.installments}x</span>}
                              {att.amount > 0 && <span>{fmt(Number(att.amount))}</span>}
                              {att.mp_payment_id && <span>ID: {att.mp_payment_id}</span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <Separator />
                {((selected.items as any[]) || []).map((item: any, idx: number) => (
                  <div key={`${item.product_id || item.name || "i"}-${idx}`} className="flex justify-between text-sm"><span>{item.quantity}x {item.name}</span><span>{fmt(item.price * item.quantity)}</span></div>
                ))}
                <Separator />
                <div className="flex justify-between font-bold"><span>Total</span><span className="text-primary">{fmt(Number(selected.total_amount))}</span></div>
                {selected.notes && <><Separator /><p className="text-sm"><span className="text-muted-foreground">Obs:</span> {selected.notes}</p></>}
                {typeof (selected as any).cutlery_requested === "boolean" && (
                  <>
                    <Separator />
                    <p className="text-sm flex items-center gap-1.5">
                      <span className="text-muted-foreground">🍴 Talheres:</span>
                      <span className="font-medium">
                        {(selected as any).cutlery_requested
                          ? `Sim${(selected as any).cutlery_quantity ? ` — ${(selected as any).cutlery_quantity} ${(selected as any).cutlery_quantity === 1 ? "kit" : "kits"}` : ""}`
                          : "Não"}
                      </span>
                    </p>
                  </>
                )}

                {/* Painel de split só faz sentido para pedidos pagos via gateway online. */}
                {getPaymentChannel(selected) === "online" && (
                  <PaymentSplitPanel
                    orderId={selected.id}
                    paymentSnapshot={selected.payment_split_snapshot}
                    paymentDetails={selected.payment_details}
                  />
                )}
              </div>
              <DialogFooter className="flex-col gap-2 sm:flex-col px-6 py-4 border-t shrink-0 bg-background">
                {nextStatus[selected.status] && (
                  <Button
                    className="w-full"
                    onClick={() => handleStatusChange(selected.id, nextStatus[selected.status], selected)}
                    disabled={isOrderBusy(selected.id)}
                  >
                    {updatingOrderIds.includes(selected.id) && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    Avançar para: {statusLabels[nextStatus[selected.status]]}
                  </Button>
                )}
                {selected.status !== "cancelled" && selected.status !== "delivered" && (
                  <Button
                    variant="destructive"
                    className="w-full"
                    onClick={() => updateStatus.mutate({ id: selected.id, status: "cancelled" })}
                    disabled={isOrderBusy(selected.id)}
                  >
                    {updatingOrderIds.includes(selected.id) && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
                    Cancelar Pedido
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="w-full text-destructive hover:text-destructive"
                  onClick={() => setDeleteTarget(selected)}
                  disabled={isOrderBusy(selected.id)}
                >
                  {deletingOrderIds.includes(selected.id) ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                  Excluir Pedido
                </Button>
                {/* Evidências de chargeback só se aplicam a pedidos online. */}
                {getPaymentChannel(selected) === "online" && (
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => setEvidenceTarget(selected)}
                  >
                    <ShieldAlert className="h-4 w-4 mr-2" />
                    Anexar evidências para contestação
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {evidenceTarget && (
        <ChargebackEvidenceManager
          open={!!evidenceTarget}
          onOpenChange={(open) => !open && setEvidenceTarget(null)}
          orderId={evidenceTarget.id}
          restaurantId={evidenceTarget.restaurant_id}
          orderNumber={(evidenceTarget as any).display_number ?? evidenceTarget.order_number}
        />
      )}

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleteOrder.isPending) {
            setDeleteTarget(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir pedido #{deleteTarget ? getDisplayOrderNumber(deleteTarget) : ""}?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O pedido será removido permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteOrder.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteOrder.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (deleteTarget) {
                  deleteOrder.mutate(deleteTarget);
                }
              }}
            >
              {deleteOrder.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Driver Selection Dialog */}
      <Dialog open={!!driverDialogOrder} onOpenChange={(open) => !open && setDriverDialogOrder(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Selecionar Entregador</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Pedido #{driverDialogOrder ? getDisplayOrderNumber(driverDialogOrder) : ""} — escolha o entregador para esta entrega.
          </p>
          <Select value={selectedDriverId} onValueChange={setSelectedDriverId}>
            <SelectTrigger><SelectValue placeholder="Selecione um entregador" /></SelectTrigger>
            <SelectContent>
              {activeDrivers.map((d) => (
                <SelectItem key={d.id} value={d.id}>{d.name}{d.phone ? ` · ${d.phone}` : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDriverDialogOrder(null)}>Cancelar</Button>
            <Button onClick={confirmDriverAndAdvance} disabled={updateStatus.isPending}>
              {updateStatus.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Confirmar Saída
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
