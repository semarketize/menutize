import { useMemo, useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { isPagarmePaymentApproved, useRestaurantPaymentPublic } from "@/hooks/useRestaurantPaymentPublic";
import { MenuThemeProvider } from "@/contexts/MenuThemeContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Loader2, Copy, Check, ArrowLeft, QrCode, Clock, CheckCircle2, XCircle, RefreshCcw } from "lucide-react";
import { toast } from "sonner";
import { dispatchPaymentEvent } from "@/lib/whatsapp-payment-events";

const fmt = (v: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

function useCountdown(expiresAt: string | null | undefined) {
  const [remaining, setRemaining] = useState<number>(0);
  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => {
      const diff = Math.max(0, new Date(expiresAt).getTime() - Date.now());
      setRemaining(diff);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  const minutes = Math.floor(remaining / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return { remaining, label: `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}` };
}

type PixOrder = {
  id: string;
  order_number: number;
  total_amount: number;
  payment_status: string | null;
  status: string;
  payment_qr_code: string | null;
  payment_qr_code_image: string | null;
  payment_expires_at: string | null;
  restaurant_id: string;
  order_type: string;
  customer_cpf: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  payment_gateway_provider: string | null;
  payment_details: Record<string, any> | null;
};

export default function PixPayment() {
  const { slugOrId, orderId } = useParams<{ slugOrId: string; orderId: string }>();
  const navigate = useNavigate();
  const { data: restaurant } = useResolvedRestaurant(slugOrId);
  const { data: paymentConfig } = useRestaurantPaymentPublic(restaurant?.id);
  const primaryColor = restaurant?.theme_primary_color || "#ea580c";

  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const pollRef = useRef<number | null>(null);

  // Realtime + initial fetch
  const { data: order, refetch } = useQuery<PixOrder | null>({
    queryKey: ["pix_order", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("id, order_number, total_amount, payment_status, status, payment_qr_code, payment_qr_code_image, payment_expires_at, restaurant_id, order_type, customer_cpf, customer_name, customer_phone, payment_gateway_provider, payment_details")
        .eq("id", orderId!)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as PixOrder | null;
    },
    enabled: !!orderId,
    refetchInterval: 5000,
  });

  const backToMenu = () => {
    const target = restaurant?.slug || slugOrId;
    if (!target) return navigate("/", { replace: true });
    const mode = order?.order_type === "dine_in" ? "mesa" : "delivery";
    navigate(`/menu/${target}/${mode}`);
  };

  // Realtime subscription
  useEffect(() => {
    if (!orderId) return;
    const channel = supabase
      .channel(`order_${orderId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${orderId}` }, () => {
        refetch();
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orderId, refetch]);

  const qrCodeImageSrc = useMemo(() => {
    if (!order?.payment_qr_code_image) return null;
    if (order.payment_qr_code_image.startsWith("http")) return order.payment_qr_code_image;
    return `data:image/png;base64,${order.payment_qr_code_image}`;
  }, [order?.payment_qr_code_image]);

  // Dispara mensagem de WhatsApp "PIX gerado" ao restaurante configurado.
  // Só envia uma vez por pedido (idempotência via customer_messages).
  const pixSentRef = useRef(false);
  useEffect(() => {
    if (pixSentRef.current) return;
    if (!order || !restaurant) return;
    if (!order.payment_qr_code) return;
    if (order.payment_status !== "awaiting_payment") return;
    if (!order.customer_phone) return;

    pixSentRef.current = true;
    void dispatchPaymentEvent({
      trigger: "pix_generated",
      order: {
        id: order.id,
        order_number: order.order_number,
        status: order.status,
        order_type: order.order_type,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        total_amount: order.total_amount,
        items: [],
        payment_qr_code: order.payment_qr_code,
        payment_expires_at: order.payment_expires_at,
        payment_method: "pix",
        restaurant_id: order.restaurant_id,
      },
      restaurant: {
        id: restaurant.id,
        slug: restaurant.slug,
        name: restaurant.name,
        phone: (restaurant as any).phone,
      },
      payment: {
        codigo_pix: order.payment_qr_code,
        validade_pix: order.payment_expires_at,
        link_pagamento: `${window.location.origin}/menu/${restaurant.slug || slugOrId}/pagamento/${order.id}`,
      },
    });
  }, [order, restaurant, slugOrId]);

  useEffect(() => {
    if (!orderId || !order || order.payment_status !== "awaiting_payment") return;
    if (order.payment_qr_code && order.payment_qr_code_image) return;

    let cancelled = false;
    void (async () => {
      try {
        const { error } = await supabase.functions.invoke("pagarme-create-pix-payment", {
          body: { order_id: orderId },
        });
        if (!cancelled && !error) {
          refetch();
        }
      } catch {
        if (!cancelled) toast.error("Não foi possível gerar o PIX agora.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [orderId, order, refetch]);

  // Polling backup (a cada 4s, só enquanto awaiting)
  useEffect(() => {
    if (!orderId || !order) return;
    if (order.payment_status !== "awaiting_payment") return;
    const poll = async () => {
      try {
        await supabase.functions.invoke("pagarme-check-payment", { body: { order_id: orderId } });
        refetch();
      } catch { /* ignore */ }
    };
    pollRef.current = window.setInterval(poll, 4000);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [orderId, order?.payment_status, refetch]);

  const { label: countdown, remaining } = useCountdown(order?.payment_expires_at);
  const onlineApproved = isPagarmePaymentApproved(paymentConfig);
  const expirationDateLabel = useMemo(() => {
    if (!order?.payment_expires_at) return null;
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(order.payment_expires_at));
  }, [order?.payment_expires_at]);

  useEffect(() => {
    if (!order || onlineApproved) return;
    navigate(`/menu/${slugOrId}/pedido/${orderId}`, { replace: true });
  }, [onlineApproved, navigate, order, orderId, slugOrId]);

  // Quando confirmado, redireciona pra tracking
  useEffect(() => {
    if (order?.payment_status === "paid") {
      const t = setTimeout(() => {
        navigate(`/menu/${slugOrId}/pedido/${orderId}`);
      }, 1800);
      return () => clearTimeout(t);
    }
  }, [order?.payment_status, navigate, slugOrId, orderId]);

  const handleCopy = async () => {
    if (!order?.payment_qr_code) return;
    try {
      await navigator.clipboard.writeText(order.payment_qr_code);
      setCopied(true);
      toast.success("Código PIX copiado!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const handleRegeneratePix = async () => {
    if (!orderId || regenerating) return;
    try {
      setRegenerating(true);
      const { error } = await supabase.functions.invoke("pagarme-create-pix-payment", {
        body: { order_id: orderId, force: true },
      });
      if (error) throw error;
      await refetch();
      toast.success("Nova cobrança PIX gerada com sucesso.");
    } catch {
      toast.error("Não foi possível gerar uma nova cobrança agora.");
    } finally {
      setRegenerating(false);
    }
  };

  if (!order) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#fafafa" }}>
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!onlineApproved) {
    return null;
  }

  // Helper centralizado: garante coerência com as outras telas (OrderTracking,
  // CardPayment, admin Orders) sobre o que conta como "pago via gateway".
  const isPaid = order.payment_status === "paid";
  // Só considera "expirado" se já temos um expires_at registrado pelo gateway.
  // Sem isso, o countdown começa em 0 e mostra erro mesmo enquanto o QR ainda
  // está sendo gerado pela Edge Function (race condition no pós-checkout).
  const isExpired =
    order.payment_status === "expired" ||
    (!!order.payment_expires_at &&
      remaining <= 0 &&
      order.payment_status === "awaiting_payment");
  const isFailed = order.payment_status === "failed" || order.payment_status === "refunded";

  return (
    <MenuThemeProvider value={{ primaryColor, secondaryColor: primaryColor }}>
      <div className="min-h-screen pb-10" style={{ backgroundColor: "#fafafa", "--menu-primary": primaryColor } as React.CSSProperties}>
        <div className="max-w-md mx-auto px-4 pt-4 space-y-4 animate-fade-up">
          {/* Header */}
          <div className="flex items-center gap-3">
            <button
              onClick={backToMenu}
              className="shrink-0 inline-flex items-center justify-center h-10 w-10 rounded-md text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-lg font-bold leading-tight">Pagamento PIX</h1>
              <p className="text-xs text-muted-foreground">Pedido #{order.order_number}</p>
            </div>
          </div>

          {/* Status: PAGO */}
          {isPaid && (
            <Card className="p-8 text-center space-y-4 border-green-200 bg-green-50/50">
              <div className="mx-auto h-20 w-20 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="h-12 w-12 text-green-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-green-700">Pagamento confirmado!</h2>
                <p className="text-sm text-muted-foreground mt-1">Redirecionando para acompanhar seu pedido...</p>
              </div>
              <Loader2 className="h-5 w-5 animate-spin mx-auto text-green-600" />
            </Card>
          )}

          {/* Status: EXPIRADO */}
          {isExpired && !isPaid && (
            <Card className="p-8 text-center space-y-4 border-destructive/30 bg-destructive/5">
              <div className="mx-auto h-20 w-20 rounded-full bg-destructive/10 flex items-center justify-center">
                <XCircle className="h-12 w-12 text-destructive" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-destructive">Tempo expirado</h2>
                <p className="text-sm text-muted-foreground mt-1">O QR Code não está mais válido. Refaça o pedido.</p>
                {expirationDateLabel && (
                  <p className="text-xs text-muted-foreground mt-2">Último vencimento: {expirationDateLabel}</p>
                )}
              </div>
              <Button onClick={handleRegeneratePix} className="w-full gap-2" disabled={regenerating} size="lg">
                {regenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCcw className="h-4 w-4" />}
                Gerar novo QR Code PIX
              </Button>
              <Button onClick={backToMenu} variant="outline" className="w-full">
                Voltar ao cardápio
              </Button>
            </Card>
          )}

          {/* Status: FALHOU */}
          {isFailed && !isPaid && !isExpired && (
            <Card className="p-8 text-center space-y-4 border-destructive/30">
              <XCircle className="h-12 w-12 text-destructive mx-auto" />
              <div>
                <h2 className="text-xl font-bold">Pagamento não autorizado</h2>
                <p className="text-sm text-muted-foreground mt-1">Tente novamente ou volte ao cardápio.</p>
              </div>
              <Button onClick={backToMenu} variant="outline" className="w-full">
                Voltar ao cardápio
              </Button>
            </Card>
          )}

          {/* Status: AGUARDANDO */}
          {!isPaid && !isExpired && !isFailed && qrCodeImageSrc && (
            <>
              {/* Valor + Countdown */}
              <Card className="p-4 flex items-center justify-between bg-gradient-to-br from-card to-muted/30">
                <div>
                  <p className="text-xs text-muted-foreground">Valor a pagar</p>
                  <p className="text-2xl font-bold" style={{ color: primaryColor }}>{fmt(Number(order.total_amount))}</p>
                  {expirationDateLabel && (
                    <p className="mt-1 text-xs text-muted-foreground">Válido até {expirationDateLabel}</p>
                  )}
                </div>
                <div className="text-right">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground justify-end">
                    <Clock className="h-3.5 w-3.5" />
                    Expira em
                  </div>
                  <p className="text-lg font-mono font-bold tabular-nums">{countdown}</p>
                </div>
              </Card>

              {/* QR Code */}
              <Card className="p-6 text-center space-y-3">
                <div className="flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground">
                  <QrCode className="h-4 w-4" />
                  Escaneie o QR Code com seu banco
                </div>
                <div className="mx-auto inline-block p-3 bg-white rounded-xl border-2" style={{ borderColor: primaryColor + "20" }}>
                  <img
                    src={qrCodeImageSrc}
                    alt="QR Code PIX"
                    className="w-56 h-56 mx-auto"
                    loading="lazy"
                  />
                </div>
              </Card>

              {/* Copia e cola */}
              <Card className="p-4 space-y-3">
                <p className="text-sm font-medium text-center text-muted-foreground">ou use o PIX Copia e Cola</p>
                <div className="bg-muted/50 rounded-lg p-3 text-xs font-mono break-all max-h-20 overflow-y-auto border">
                  {order.payment_qr_code}
                </div>
                <Button
                  onClick={handleCopy}
                  className="w-full gap-2"
                  style={{ backgroundColor: copied ? "#16a34a" : primaryColor, color: "#fff" }}
                  size="lg"
                >
                  {copied ? <><Check className="h-5 w-5" /> Copiado!</> : <><Copy className="h-5 w-5" /> Copiar código PIX</>}
                </Button>
              </Card>

              {/* Status indicador */}
              <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: primaryColor }} />
                  <span className="relative inline-flex rounded-full h-2 w-2" style={{ backgroundColor: primaryColor }} />
                </span>
                Aguardando pagamento... a tela atualiza sozinha
              </div>

              {/* Instruções */}
              <Card className="p-4 bg-blue-50/50 border-blue-100">
                <p className="text-xs font-semibold text-blue-900 mb-2">Como pagar</p>
                <ol className="text-xs text-blue-900/80 space-y-1 list-decimal list-inside">
                  <li>Abra o app do seu banco</li>
                  <li>Escolha pagar com PIX → QR Code (ou Copia e Cola)</li>
                  <li>Escaneie o código acima e confirme</li>
                  <li>Pronto! O pedido será confirmado automaticamente</li>
                </ol>
              </Card>
            </>
          )}

          {/* Loading state */}
          {!isPaid && !isExpired && !isFailed && !qrCodeImageSrc && (
            <Card className="p-8 text-center space-y-3">
              <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Gerando QR Code PIX...</p>
            </Card>
          )}
        </div>
      </div>
    </MenuThemeProvider>
  );
}
