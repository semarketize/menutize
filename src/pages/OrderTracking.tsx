import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Loader2, CheckCircle2, Clock, ChefHat, Package, Truck, XCircle, Star, Timer, Copy, AlertTriangle, Check, Wallet, ShieldCheck, CreditCard, Banknote, QrCode, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { Tables } from "@/integrations/supabase/types";
import { hexToRgb } from "@/contexts/MenuThemeContext";
import { getRefundStatus } from "@/lib/refund-status";
import {
  getPaymentChannel,
  isPaidOnline,
  isPaid as paymentIsPaid,
  isAwaitingPayment,
  isPaymentFailed,
  getPaymentMethodLabel,
  getPendingPaymentInstruction,
} from "@/lib/payment-channel";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { PaymentTimeline } from "@/components/menu/PaymentTimeline";

type Order = Tables<"orders">;

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

const statusConfig: Record<string, { label: string; icon: any; color: string; step: number }> = {
  pending: { label: "Pendente", icon: Clock, color: "text-muted-foreground", step: 0 },
  confirmed: { label: "Confirmado", icon: CheckCircle2, color: "text-blue-500", step: 1 },
  preparing: { label: "Preparando", icon: ChefHat, color: "text-warning", step: 2 },
  ready: { label: "Pronto", icon: Package, color: "text-primary", step: 3 },
  out_for_delivery: { label: "Saiu p/ Entrega", icon: Truck, color: "text-violet-500", step: 4 },
  delivered: { label: "Entregue", icon: Truck, color: "text-success", step: 5 },
  cancelled: { label: "Cancelado", icon: XCircle, color: "text-destructive", step: -1 },
};

const allSteps = ["pending", "confirmed", "preparing", "ready", "out_for_delivery", "delivered"];

const stepDescriptions: Record<string, (orderType: string) => string> = {
  pending: () => "Aguardando confirmação do restaurante.",
  confirmed: () => "Pedido confirmado! Em breve será preparado.",
  preparing: () => "A cozinha está preparando seu pedido.",
  ready: (t) => t === "pickup" ? "Pronto pra retirada!" : t === "dine_in" ? "Pronto, bom apetite!" : "Pronto, aguardando entregador.",
  out_for_delivery: () => "Saiu pra entrega! Em breve chega aí.",
  delivered: () => "Pedido entregue. Bom apetite! 🎉",
};

const orderTypeLabels: Record<string, string> = {
  delivery: "Delivery",
  pickup: "Retirada",
  dine_in: "Mesa",
};

const paymentStatusConfig: Record<string, { label: string; tone: "default" | "secondary" | "destructive" | "outline"; description: string }> = {
  awaiting_payment: {
    label: "Aguardando pagamento",
    tone: "secondary",
    description: "Estamos aguardando a confirmação do pagamento para seguir com o pedido.",
  },
  paid: {
    label: "Pagamento aprovado",
    tone: "default",
    description: "Pagamento confirmado no backend. O restaurante já pode seguir com a preparação.",
  },
  failed: {
    label: "Pagamento recusado",
    tone: "destructive",
    description: "O pagamento não foi autorizado. Você pode tentar novamente com outra forma de pagamento.",
  },
  expired: {
    label: "Pagamento expirado",
    tone: "destructive",
    description: "O tempo do pagamento terminou antes da confirmação.",
  },
  refunded: {
    label: "Pagamento estornado",
    tone: "outline",
    description: "O pagamento foi estornado pela operadora.",
  },
};

function EstimatedTimeCard({ order, restaurant, primaryColor }: { order: Order; restaurant: any; primaryColor: string }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const isDelivery = order.order_type === "delivery";

  const estimatedMinMin = isDelivery
    ? (restaurant?.delivery_time_min || 30)
    : (restaurant?.pickup_time_min || 15);

  const estimatedMinMax = isDelivery
    ? (restaurant?.delivery_time_max || 60)
    : (restaurant?.pickup_time_max || 30);

  const orderCreated = new Date(order.created_at).getTime();
  const elapsedMs = now - orderCreated;
  const elapsedMin = Math.floor(elapsedMs / 60000);
  const elapsedSec = Math.floor((elapsedMs % 60000) / 1000);

  const progress = Math.min(100, (elapsedMin / estimatedMinMax) * 100);
  const remainingMin = Math.max(0, estimatedMinMax - elapsedMin);
  const isOverdue = elapsedMin > estimatedMinMax;

  if (order.status === "delivered" || order.status === "cancelled") return null;

  const typeLabel = isDelivery ? "entrega" : order.order_type === "pickup" ? "retirada" : "preparo";

  return (
    <Card>
      <CardContent className="py-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full flex items-center justify-center" style={{ backgroundColor: `rgba(${hexToRgb(primaryColor)}, 0.1)` }}>
            <Timer className="h-5 w-5" style={{ color: primaryColor }} />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium">Tempo estimado de {typeLabel}</p>
            <p className="text-lg font-bold" style={{ color: primaryColor }}>
              {estimatedMinMin}–{estimatedMinMax} min
            </p>
          </div>
        </div>

        <div className="h-2 rounded-full bg-muted overflow-hidden">
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, backgroundColor: primaryColor }} />
        </div>

        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">
            Tempo decorrido: <span className="font-medium text-foreground">{elapsedMin}:{elapsedSec.toString().padStart(2, "0")}</span>
          </span>
          {isOverdue ? (
            <span className="font-medium text-amber-600">Atrasado</span>
          ) : (
            <span className="text-muted-foreground">
              Faltam ~<span className="font-medium text-foreground">{remainingMin} min</span>
            </span>
          )}
        </div>

        {order.status === "ready" && (
          <div className="text-center py-2 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg border border-emerald-200 dark:border-emerald-800">
            <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              🎉 Seu pedido está pronto!
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
  );
}

export default function OrderTracking() {
  const { slugOrId, orderId } = useParams<{ slugOrId: string; orderId: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncState, setSyncState] = useState<"idle" | "syncing" | "error">("idle");
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0); // re-render para "há X segundos"

  const { data: restaurant } = useQuery({
    queryKey: ["tracking-restaurant", order?.restaurant_id],
    queryFn: async () => {
      const { data, error } = await supabase
        // 🔒 SEGURANÇA [VULN-1]: usa view pública (restaurants_public) — nunca a tabela base,
        // que contém colunas sensíveis (kitchen_access_code, waiter_access_code, cnpj). CWE-200.
        .from("restaurants_public")
        .select("delivery_time_min, delivery_time_max, pickup_time_min, pickup_time_max, name, phone, theme_primary_color, theme_secondary_color")
        .eq("id", order!.restaurant_id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!order?.restaurant_id,
  });

  const { data: driverData } = useQuery({
    queryKey: ["tracking-driver", order?.driver_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("delivery_drivers")
        .select("name, phone, vehicle_type")
        .eq("id", order!.driver_id!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!order?.driver_id,
  });

  const primaryColor = restaurant?.theme_primary_color || "#ea580c";

  const prevStatusRef = useRef<string | null>(null);
  const prevPaymentStatusRef = useRef<string | null>(null);
  const paymentPollRef = useRef<number | null>(null);
  const [manualRefreshingPayment, setManualRefreshingPayment] = useState(false);
  const errorCountRef = useRef(0);
  const pollTimeoutRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);

  const handleManualPaymentRefresh = async () => {
    if (!orderId || manualRefreshingPayment) return;
    setManualRefreshingPayment(true);
    try {
      const { error } = await supabase.functions.invoke("pagarme-check-payment", {
        body: { order_id: orderId },
      });
      if (error) throw error;
      // O canal Realtime já recebe a atualização da row; aqui apenas damos
      // feedback explícito de que a verificação foi disparada.
      toast.success("Status do pagamento atualizado.");
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível verificar o pagamento agora. Tente novamente em instantes.");
    } finally {
      setManualRefreshingPayment(false);
    }
  };

  const playStatusSound = useCallback(() => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "sine";
      osc.frequency.setValueAtTime(587, ctx.currentTime);
      osc.frequency.setValueAtTime(784, ctx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.4);
    } catch {}
  }, []);

  // ---- Polling adaptativo com backoff em erro e pausa em background ----
  // Anon clients não podem assinar realtime na tabela `orders` (RLS bloqueia),
  // então usamos polling. O intervalo se adapta ao estado do pedido:
  //  - pedido ativo (pending/confirmed/preparing): 4s — atualizações rápidas
  //  - aguardando pagamento online: 4s
  //  - pronto / saiu p/ entrega: 8s
  //  - entregue / cancelado: 30s (apenas para refletir reembolso/avaliação)
  //  - aba oculta: pausa total
  //  - erro: backoff exponencial até 30s
  const computeNextDelay = useCallback((current: Order | null): number => {
    if (errorCountRef.current > 0) {
      return Math.min(30_000, 2_000 * 2 ** Math.min(errorCountRef.current, 4));
    }
    const status = current?.status;
    const paymentStatus = current?.payment_status;
    if (status === "delivered" || status === "cancelled") return 30_000;
    if (status === "ready" || status === "out_for_delivery") return 8_000;
    if (paymentStatus === "awaiting_payment" || (paymentStatus as string) === "processing") return 4_000;
    return 4_000;
  }, []);

  const fetchOrderOnce = useCallback(async (silent = false) => {
    if (!orderId || inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) setSyncState("syncing");
    try {
      const { data, error } = await (supabase as any).rpc("get_order_tracking", {
        _order_id: orderId,
      });
      if (error) throw error;
      if (!data) {
        // Pedido não encontrado — não é erro de rede; encerra loading mas mantém estado.
        errorCountRef.current = 0;
        setSyncState("idle");
        setLastSyncAt(Date.now());
        return;
      }
      const updated = data as any;
      const prevStatus = prevStatusRef.current;
      const prevPayment = prevPaymentStatusRef.current;
      if (prevStatus && updated.status !== prevStatus) {
        playStatusSound();
        const cfg = statusConfig[updated.status as keyof typeof statusConfig];
        if (cfg) toast.info(`Pedido atualizado: ${cfg.label}`, { duration: 4000 });
      }
      if (prevPayment !== "paid" && updated.payment_status === "paid") {
        toast.success("Pagamento confirmado!", { duration: 4000 });
      }
      prevStatusRef.current = updated.status;
      prevPaymentStatusRef.current = updated.payment_status;
      setOrder(updated);
      errorCountRef.current = 0;
      setSyncState("idle");
      setLastSyncAt(Date.now());
    } catch {
      errorCountRef.current += 1;
      setSyncState("error");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [orderId, playStatusSound]);

  useEffect(() => {
    if (!orderId) return;

    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      if (document.visibilityState === "hidden") return; // pausa em background
      const delay = computeNextDelay(order);
      pollTimeoutRef.current = window.setTimeout(async () => {
        await fetchOrderOnce(true);
        scheduleNext();
      }, delay);
    };

    const clearTimer = () => {
      if (pollTimeoutRef.current != null) {
        window.clearTimeout(pollTimeoutRef.current);
        pollTimeoutRef.current = null;
      }
    };

    // Fetch inicial + agenda próximo
    (async () => {
      await fetchOrderOnce(false);
      scheduleNext();
    })();

    // Retoma imediatamente quando a aba volta a ficar visível
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        clearTimer();
        void fetchOrderOnce(true).then(scheduleNext);
      } else {
        clearTimer();
      }
    };
    // Refetch ao recuperar conexão
    const onOnline = () => {
      clearTimer();
      void fetchOrderOnce(true).then(scheduleNext);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      clearTimer();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
    };
    // Reage a mudanças de estado para recalcular o próximo delay.
  }, [orderId, fetchOrderOnce, computeNextDelay, order?.status, order?.payment_status]);

  // Tick a cada 10s só pra atualizar o "atualizado há X" sem refetch.
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 10_000);
    return () => window.clearInterval(id);
  }, []);

  const handleManualRefresh = useCallback(async () => {
    await fetchOrderOnce(false);
  }, [fetchOrderOnce]);

  useEffect(() => {
    if (!orderId || !order) return;
    if (order.payment_gateway_provider !== "pagarme") return;
    const pendingStatuses = ["awaiting_payment", "processing"];
    if (!pendingStatuses.includes(order.payment_status ?? "")) return;

    const pollPaymentStatus = async () => {
      try {
        await supabase.functions.invoke("pagarme-check-payment", {
          body: { order_id: orderId },
        });
      } catch {
        // Mantém a tela reativa sem bloquear o cliente em caso de erro transitório.
      }
    };

    void pollPaymentStatus();
    paymentPollRef.current = window.setInterval(pollPaymentStatus, 5000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") void pollPaymentStatus();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (paymentPollRef.current) {
        clearInterval(paymentPollRef.current);
        paymentPollRef.current = null;
      }
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [orderId, order]);

  const copyTrackingLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Link do pedido copiado!");
  };

  const whatsappUrl = restaurant?.phone
    ? `https://wa.me/${restaurant.phone.replace(/\D/g, "")}?text=${encodeURIComponent(`Olá! Gostaria de informações sobre o pedido #${order?.order_number}`)}`
    : null;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa]">
        <Loader2 className="h-8 w-8 animate-spin" style={{ color: primaryColor }} />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa]">
        <Card className="max-w-md w-full">
          <CardContent className="py-10 text-center space-y-4">
            <p className="text-muted-foreground">Pedido não encontrado.</p>
            <Button asChild variant="outline">
              <Link to={`/menu/${slugOrId}/delivery`}>Voltar ao cardápio</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const config = statusConfig[order.status] || statusConfig.pending;
  const StatusIcon = config.icon;
  const currentStep = config.step;
  const items = (order.items as any[]) || [];
  const paymentConfig = order.payment_status ? paymentStatusConfig[order.payment_status] : null;
  const refundInfo = getRefundStatus(order);

  // Texto "atualizado há X" — depende de `tick` para re-render periódico.
  void tick;
  const secondsSinceSync = lastSyncAt ? Math.floor((Date.now() - lastSyncAt) / 1000) : null;
  const lastSyncLabel =
    secondsSinceSync == null
      ? "—"
      : secondsSinceSync < 5
      ? "agora"
      : secondsSinceSync < 60
      ? `há ${secondsSinceSync}s`
      : `há ${Math.floor(secondsSinceSync / 60)} min`;
  const isTerminal = order.status === "delivered" || order.status === "cancelled";

  return (
    <div className="min-h-screen bg-[#fafafa] p-4">
      <div className="max-w-lg mx-auto space-y-4">
        {/* Header */}
        <div className="text-center space-y-2 py-6">
          {restaurant?.name && (
            <p className="text-sm text-muted-foreground font-medium">{restaurant.name}</p>
          )}
          <div className={`inline-flex p-4 rounded-full bg-muted ${config.color}`}>
            <StatusIcon className="h-10 w-10" />
          </div>
          <h1 className="text-2xl font-bold">Pedido #{order.order_number}</h1>
          <div className="flex items-center justify-center gap-2">
            <Badge variant="outline" className="text-base px-4 py-1">{config.label}</Badge>
            <Badge variant="secondary" className="text-xs">{orderTypeLabels[order.order_type] || order.order_type}</Badge>
          </div>

          {/* Indicador de sincronização ao vivo */}
          {!isTerminal && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  syncState === "error"
                    ? "bg-amber-50 text-amber-800 border border-amber-200"
                    : syncState === "syncing"
                    ? "bg-muted text-muted-foreground"
                    : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                }`}
                aria-live="polite"
              >
                {syncState === "syncing" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : syncState === "error" ? (
                  <AlertTriangle className="h-3 w-3" />
                ) : (
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 animate-ping" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                )}
                <span>
                  {syncState === "syncing"
                    ? "Atualizando…"
                    : syncState === "error"
                    ? "Sem conexão — tentando novamente"
                    : `Ao vivo • atualizado ${lastSyncLabel}`}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-[11px]"
                onClick={handleManualRefresh}
                disabled={syncState === "syncing"}
              >
                <RefreshCw className={`h-3 w-3 ${syncState === "syncing" ? "animate-spin" : ""}`} />
                Atualizar
              </Button>
            </div>
          )}
        </div>

        {/* Banner amarelo de "pagar na entrega" — só para pedidos OFFLINE
            que ainda não foram pagos. Para pagamentos ONLINE (já passaram
            pelo gateway, mesmo se em análise), o card "Status do pagamento"
            abaixo cuida da comunicação. */}
        {getPaymentChannel(order) === "offline"
          && !paymentIsPaid(order)
          && order.status !== "delivered"
          && order.status !== "cancelled" && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-amber-900">
                {getPaymentMethodLabel(order)}
              </p>
              <p className="text-xs text-amber-800">
                {getPendingPaymentInstruction(order)
                  || "Pagamento será feito no ato da entrega/retirada."}
              </p>
            </div>
          </div>
        )}

        {paymentConfig && (() => {
          const pd = (order.payment_details as any) || {};
          const paid = paymentIsPaid(order);
          const pending = isAwaitingPayment(order);
          const failed = isPaymentFailed(order);
          const refunded = order.payment_status === "refunded";
          const wasPaidOnline = isPaidOnline(order);
          const channel = getPaymentChannel(order);

          const methodIcons: Record<string, typeof Wallet> = {
            credit_card: CreditCard,
            debit_card: CreditCard,
            pix: QrCode,
            cash: Banknote,
            other: Wallet,
          };
          const MethodIcon = methodIcons[order.payment_method || ""] || Wallet;

          const installments = Number(pd.installments || 0);
          const lastFour = pd.last_four || pd.card_last_four;

          // Estilos por estado — usando classes de cor diretas (Tailwind utility)
          // para manter consistência com os outros banners da página.
          const styleByState = paid
            ? {
                wrapper: "border-green-200 bg-green-50/60",
                iconWrapper: "bg-green-100 text-green-700",
                title: "text-green-900",
                body: "text-green-800",
                Icon: ShieldCheck,
              }
            : failed
            ? {
                wrapper: "border-destructive/30 bg-destructive/5",
                iconWrapper: "bg-destructive/10 text-destructive",
                title: "text-destructive",
                body: "text-destructive/90",
                Icon: XCircle,
              }
            : refunded
            ? {
                wrapper: "border-muted bg-muted/30",
                iconWrapper: "bg-muted text-muted-foreground",
                title: "text-foreground",
                body: "text-muted-foreground",
                Icon: Wallet,
              }
            : {
                wrapper: "border-amber-200 bg-amber-50/60",
                iconWrapper: "bg-amber-100 text-amber-700",
                title: "text-amber-900",
                body: "text-amber-800",
                Icon: Clock,
              };

          const StateIcon = styleByState.Icon;

          // Título principal
          const title = wasPaidOnline
            ? "Pagamento aprovado online"
            : paid
            ? "Pagamento confirmado"
            : pending && channel === "offline"
            ? `A pagar no ato da ${order.order_type === "pickup" ? "retirada" : order.order_type === "dine_in" ? "mesa" : "entrega"}`
            : paymentConfig.label;

          // Descrição contextual — usa helper para offline pendente.
          let description = paymentConfig.description;
          if (wasPaidOnline) {
            description = "Você já pagou online — não é necessário pagar na entrega.";
          } else if (paid) {
            description = "Pagamento confirmado pelo restaurante.";
          } else {
            const pending = getPendingPaymentInstruction(order);
            if (pending) description = pending;
          }

          return (
            <div className={`rounded-lg border p-4 flex items-start gap-3 ${styleByState.wrapper}`}>
              <div className={`shrink-0 inline-flex h-10 w-10 items-center justify-center rounded-full ${styleByState.iconWrapper}`}>
                <StateIcon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className={`text-sm font-semibold ${styleByState.title}`}>{title}</p>
                  <Badge variant={paymentConfig.tone} className="text-xs">{paymentConfig.label}</Badge>
                </div>
                <p className={`text-sm leading-relaxed ${styleByState.body}`}>{description}</p>

                {order.payment_method && (
                  <div className={`mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${styleByState.body}`}>
                    <span className="inline-flex items-center gap-1.5">
                      <MethodIcon className="h-3.5 w-3.5" />
                      <span className="font-medium">{getPaymentMethodLabel(order)}</span>
                    </span>
                    {wasPaidOnline && lastFour && (
                      <span>•••• {lastFour}</span>
                    )}
                    {wasPaidOnline && installments > 1 && (
                      <span>{installments}x</span>
                    )}
                    {wasPaidOnline && order.paid_at && (
                      <span className="opacity-75">
                        Pago em {format(new Date(order.paid_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                      </span>
                    )}
                  </div>
                )}

                {pending && channel === "online" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleManualPaymentRefresh}
                    disabled={manualRefreshingPayment}
                    className="mt-3 h-8 gap-1.5 text-xs"
                  >
                    {manualRefreshingPayment ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {manualRefreshingPayment ? "Verificando..." : "Já paguei — atualizar status"}
                  </Button>
                )}

                <PaymentTimeline order={order} />
              </div>
            </div>
          );
        })()}

        {refundInfo && (
          <div className={`rounded-lg border p-4 flex items-start gap-3 ${refundInfo.className}`}>
            <Wallet className="h-5 w-5 shrink-0 mt-0.5" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">Status do reembolso</p>
                <Badge variant={refundInfo.tone}>{refundInfo.label}</Badge>
              </div>
              <p className="text-xs leading-relaxed opacity-90">{refundInfo.description}</p>
              {refundInfo.occurredAt && (
                <p className="text-[11px] opacity-75">
                  Atualizado em {format(new Date(refundInfo.occurredAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Estimated Time */}
        {restaurant && <EstimatedTimeCard order={order} restaurant={restaurant} primaryColor={primaryColor} />}

        {/* Progress Steps */}
        {currentStep >= 0 && (() => {
          const steps = allSteps.filter(s => {
            if (s === "out_for_delivery" && order.order_type !== "delivery") return false;
            return true;
          });
          const currentIdx = steps.indexOf(order.status);
          return (
            <Card>
              <CardContent className="py-6 px-5">
                {/* Mobile: vertical timeline */}
                <div className="sm:hidden space-y-1">
                  {steps.map((step, idx) => {
                    const s = statusConfig[step];
                    const Icon = s.icon;
                    const isComplete = idx < currentIdx;
                    const isCurrent = idx === currentIdx;
                    const isFuture = idx > currentIdx;
                    const isLast = idx === steps.length - 1;

                    return (
                      <div key={step} className="flex gap-3 relative">
                        {/* Vertical line connector */}
                        {!isLast && (
                          <div
                            className="absolute left-5 top-10 w-0.5 h-[calc(100%-8px)]"
                            style={{
                              backgroundColor: idx < currentIdx ? primaryColor : "hsl(var(--muted))",
                            }}
                          />
                        )}

                        {/* Icon circle */}
                        <div className="relative shrink-0 flex items-start pt-0.5">
                          {isCurrent && (
                            <span
                              className="absolute inset-0 rounded-full animate-ping opacity-30"
                              style={{ backgroundColor: primaryColor, top: "2px", height: "40px", width: "40px" }}
                            />
                          )}
                          <div
                            className={`relative h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                              isFuture ? "bg-muted text-muted-foreground" : "text-white"
                            }`}
                            style={!isFuture ? { backgroundColor: primaryColor } : undefined}
                          >
                            <Icon className="h-4 w-4" />
                            {isComplete && (
                              <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-emerald-600 flex items-center justify-center border-2 border-background">
                                <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Label + description */}
                        <div className={`flex-1 pb-5 ${isLast ? "pb-0" : ""}`}>
                          <p
                            className={`text-sm leading-tight ${
                              isCurrent ? "font-bold" : isComplete ? "font-semibold text-foreground" : "text-muted-foreground"
                            }`}
                            style={isCurrent ? { color: primaryColor } : undefined}
                          >
                            {s.label}
                          </p>
                          {isCurrent && (
                            <p className="text-xs text-muted-foreground mt-1 leading-snug">
                              {stepDescriptions[step]?.(order.order_type) || ""}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop: horizontal timeline */}
                <div className="hidden sm:block">
                  <div className="relative flex items-start justify-between gap-2">
                    <div className="absolute top-5 left-5 right-5 h-0.5 bg-muted" />
                    <div
                      className="absolute top-5 left-5 h-0.5 transition-all duration-500"
                      style={{
                        backgroundColor: primaryColor,
                        width: `calc(${(currentIdx / (steps.length - 1)) * 100}% - 40px + ${currentIdx === steps.length - 1 ? "40px" : "0px"})`,
                      }}
                    />
                    {steps.map((step, idx) => {
                      const s = statusConfig[step];
                      const Icon = s.icon;
                      const isComplete = idx < currentIdx;
                      const isCurrent = idx === currentIdx;
                      const isFuture = idx > currentIdx;

                      return (
                        <div key={step} className="relative z-10 flex flex-col items-center gap-2 flex-1 min-w-0">
                          <div className="relative">
                            {isCurrent && (
                              <span
                                className="absolute inset-0 rounded-full animate-ping opacity-30"
                                style={{ backgroundColor: primaryColor }}
                              />
                            )}
                            <div
                              className={`relative h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                isFuture ? "bg-muted text-muted-foreground" : "text-white"
                              } ${isCurrent ? "scale-110 shadow-lg" : ""}`}
                              style={!isFuture ? { backgroundColor: primaryColor } : undefined}
                            >
                              <Icon className="h-5 w-5" />
                              {isComplete && (
                                <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-emerald-600 flex items-center justify-center border-2 border-background">
                                  <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`text-[11px] leading-tight text-center px-1 ${
                              isCurrent ? "font-bold" : isComplete ? "font-semibold text-foreground" : "text-muted-foreground"
                            }`}
                            style={isCurrent ? { color: primaryColor } : undefined}
                          >
                            {s.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {currentIdx >= 0 && (
                    <p className="text-xs text-muted-foreground text-center mt-4 leading-snug">
                      {stepDescriptions[order.status]?.(order.order_type) || ""}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })()}

        {/* Order Details */}
        <Card>
          <CardHeader><CardTitle className="text-base">Detalhes do Pedido</CardTitle></CardHeader>
          <CardContent className="space-y-3">
             {order.customer_name && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Cliente</span>
                <span>{order.customer_name}</span>
              </div>
            )}
            {order.table_number && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Mesa</span>
                <span>{order.table_number}</span>
              </div>
            )}
            {order.delivery_address && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Endereço</span>
                <span className="text-right max-w-[200px]">{order.delivery_address}</span>
              </div>
            )}
            {/* Driver info for out_for_delivery */}
            {order.driver_id && driverData && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Entregador</span>
                <span className="font-medium">{driverData.name}</span>
              </div>
            )}
            <Separator />
            {items.map((item: any, idx: number) => {
              const optionsTotal = (item.options || []).reduce((s: number, o: any) => s + (o.price || 0), 0);
              const grouped = (item.options || []).reduce((acc: Record<string, any[]>, o: any) => {
                const key = o.groupName || "Opções";
                if (!acc[key]) acc[key] = [];
                acc[key].push(o);
                return acc;
              }, {} as Record<string, any[]>);
              return (
                <div key={idx} className="space-y-0.5">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{item.quantity}x {item.name}</span>
                    <span className="shrink-0">{fmt((item.price + optionsTotal) * item.quantity)}</span>
                  </div>
                  {Object.entries(grouped).map(([group, opts]: [string, any[]]) => (
                    <p key={group} className="text-xs text-muted-foreground pl-4">
                      <span className="font-medium">{group}:</span>{" "}
                      {opts.map((o: any) => o.name + (o.price > 0 ? ` (+${fmt(o.price)})` : "")).join(", ")}
                    </p>
                  ))}
                  {item.notes && (
                    <p className="text-xs text-muted-foreground pl-4 italic">Obs: {item.notes}</p>
                  )}
                </div>
              );
            })}
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span style={{ color: primaryColor }}>{fmt(Number(order.total_amount))}</span>
            </div>
            {order.notes && (
              <>
                <Separator />
                <div className="text-sm">
                  <span className="text-muted-foreground">Obs: </span>{order.notes}
                </div>
              </>
            )}
            {typeof (order as any).cutlery_requested === "boolean" && (
              <>
                <Separator />
                <div className="text-sm">
                  <span className="text-muted-foreground">Talheres: </span>
                  {(order as any).cutlery_requested
                    ? `Sim${(order as any).cutlery_quantity ? ` (${(order as any).cutlery_quantity})` : ""}`
                    : "Não"}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Action Buttons */}
        <div className="space-y-2">
          {whatsappUrl && (
            <Button asChild className="w-full bg-[#25D366] hover:bg-[#1da851] text-white">
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                <WhatsAppIcon className="h-4 w-4 mr-2" /> Falar com o restaurante
              </a>
            </Button>
          )}

          <Button
            variant="outline"
            className="w-full bg-white"
            style={{ borderColor: `${primaryColor}40`, color: primaryColor }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${primaryColor}0d`)}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#ffffff")}
            onClick={copyTrackingLink}
          >
            <Copy className="h-4 w-4 mr-2" /> Copiar link do pedido
          </Button>

          {order.status === "delivered" && (
            <Button
              asChild
              className="w-full text-white"
              style={{ backgroundColor: primaryColor }}
              onMouseEnter={(e) => (e.currentTarget.style.opacity = "0.9")}
              onMouseLeave={(e) => (e.currentTarget.style.opacity = "1")}
            >
              <Link to={`/menu/${slugOrId}/pedido/${orderId}/avaliar`}>
                <Star className="h-4 w-4 mr-2" /> Avaliar pedido
              </Link>
            </Button>
          )}

          <Button
            asChild
            variant="outline"
            className="w-full bg-white"
            style={{ borderColor: `${primaryColor}40`, color: primaryColor }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${primaryColor}0d`)}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "#ffffff")}
          >
            <Link to={`/menu/${slugOrId}/meus-pedidos`}>
              <Package className="h-4 w-4 mr-2" /> Meus pedidos
            </Link>
          </Button>

          <Button
            asChild
            variant="ghost"
            className="w-full hover:bg-transparent"
            style={{ color: primaryColor }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = `${primaryColor}0d`)}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = "transparent")}
          >
            <Link to={`/menu/${slugOrId}/delivery`}>Fazer novo pedido</Link>
          </Button>

        </div>
      </div>
    </div>
  );
}
