import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { isPagarmePaymentApproved, useRestaurantPaymentPublic } from "@/hooks/useRestaurantPaymentPublic";
import { MenuThemeProvider } from "@/contexts/MenuThemeContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Loader2, ArrowLeft, CreditCard, CheckCircle2, XCircle, ShieldCheck, Clock,
} from "lucide-react";
import { toast } from "sonner";

declare global {
  interface Window {
    MercadoPago?: any;
    MP_DEVICE_SESSION_ID?: string;
  }
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

export default function CardPayment() {
  const { slugOrId, orderId } = useParams<{ slugOrId: string; orderId: string }>();
  const navigate = useNavigate();
  const { data: restaurant } = useResolvedRestaurant(slugOrId);
  const { data: paymentConfig } = useRestaurantPaymentPublic(restaurant?.id);
  const primaryColor = restaurant?.theme_primary_color || "#ea580c";
  const maxInstallments = Math.min(Math.max(paymentConfig?.card_installments_max ?? 1, 1), 12);

  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [brickReady, setBrickReady] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [resultStatus, setResultStatus] = useState<"approved" | "in_process" | "rejected" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const brickControllerRef = useRef<any>(null);
  const brickContainerId = "mp-card-brick-container";

  const { data: order, refetch } = useQuery({
    queryKey: ["card_order", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("id, order_number, total_amount, payment_status, status, customer_name, customer_phone, customer_cpf, order_type, items, delivery_cep, delivery_street, delivery_number, delivery_complement, delivery_neighborhood, delivery_address, payment_details")
        .eq("id", orderId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!orderId,
    refetchInterval: 5000,
  });

  const lastStatusDetail = (order?.payment_details as any)?.mp_status_detail as string | undefined;
  const onlineApproved = isPagarmePaymentApproved(paymentConfig);
  const isHighRisk =
    lastStatusDetail === "cc_rejected_high_risk" ||
    lastStatusDetail === "rejected_high_risk" ||
    (errorMsg || "").toLowerCase().includes("risco") ||
    (errorMsg || "").toLowerCase().includes("high_risk");

  const backToMenu = () => {
    const target = restaurant?.slug || slugOrId;
    if (!target) return navigate("/", { replace: true });
    const mode = order?.order_type === "dine_in" ? "mesa" : "delivery";
    navigate(`/menu/${target}/${mode}`);
  };

  // Realtime
  useEffect(() => {
    if (!orderId) return;
    const channel = supabase
      .channel(`order_card_${orderId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "orders", filter: `id=eq.${orderId}` }, () => refetch())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [orderId, refetch]);

  // Busca a chave pública do checkout
  useEffect(() => {
    if (!order || onlineApproved) return;
    navigate(`/menu/${slugOrId}/pedido/${orderId}`, { replace: true });
  }, [onlineApproved, navigate, order, orderId, slugOrId]);

  useEffect(() => {
    let active = true;
    if (!onlineApproved) return () => { active = false; };
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("mercadopago-public-key");
        if (error) throw error;
        if (!active) return;
        if (!data?.public_key) {
          setErrorMsg("Pagamento por cartão indisponível no momento.");
          return;
        }
        setPublicKey(data.public_key);
      } catch (e: any) {
        if (!active) return;
        setErrorMsg(e?.message || "Erro ao carregar pagamento.");
      }
    })();
    return () => { active = false; };
  }, [onlineApproved]);

  // Inicializa o Card Brick
  useEffect(() => {
    if (!onlineApproved || !publicKey || !order || brickReady || resultStatus) return;
    if (order.payment_status === "paid") return;

    let cancelled = false;

    const init = async () => {
      // Aguarda o SDK carregar
      const waitForSDK = () => new Promise<void>((resolve, reject) => {
        const start = Date.now();
        const tick = () => {
          if (window.MercadoPago) return resolve();
          if (Date.now() - start > 10000) return reject(new Error("SDK não carregou"));
          setTimeout(tick, 100);
        };
        tick();
      });

      try {
        await waitForSDK();
        if (cancelled) return;

        const mp = new window.MercadoPago(publicKey, { locale: "pt-BR" });
        const bricksBuilder = mp.bricks();

        // Limpa container caso re-inicializando
        const container = document.getElementById(brickContainerId);
        if (container) container.innerHTML = "";

        const totalAmount = Number(order.total_amount);

        // Pré-preenche e-mail derivado do telefone para o cliente não digitar
        const phoneDigits = (order.customer_phone || "").replace(/\D/g, "");
        const prefilledEmail = phoneDigits
          ? `cliente${phoneDigits}@checkout.pedido.app`
          : `pedido${order.order_number}@checkout.pedido.app`;

        const controller = await bricksBuilder.create("cardPayment", brickContainerId, {
          initialization: {
            amount: totalAmount,
            payer: {
              email: prefilledEmail,
            },
          },
          customization: {
            visual: {
              style: {
                theme: "default",
                customVariables: {
                  baseColor: primaryColor,
                  formBackgroundColor: "#ffffff",
                  baseColorFirstVariant: primaryColor,
                  baseColorSecondVariant: primaryColor,
                  formPadding: "16px",
                  inputBorderRadius: "8px",
                  buttonBorderRadius: "8px",
                  fontSizeMedium: "14px",
                },
              },
              hideFormTitle: true,
              hidePaymentButton: false,
              texts: {
                formTitle: "Dados do cartão",
                cardholderName: { label: "Nome no cartão", placeholder: "Como está no cartão" },
                cardholderIdentification: { label: "CPF do titular" },
                installmentsSectionTitle: { simple: "Parcelas" },
                paymentMethods: { selectPaymentMethod: "Selecione o cartão" },
                formSubmit: "Pagar agora",
              },
            },
            paymentMethods: {
              minInstallments: 1,
              maxInstallments,
            },
          },
          callbacks: {
            onReady: () => {
              if (!cancelled) setBrickReady(true);
            },
            onSubmit: async (cardFormData: any) => {
              setProcessing(true);
              setErrorMsg(null);
              try {
                // Aguarda até 3s o MP_DEVICE_SESSION_ID popular (security.js).
                // Esse fingerprint é o fator que MAIS reduz cc_rejected_high_risk
                // e também conta pontos na medição de qualidade do MP.
                let deviceId = window.MP_DEVICE_SESSION_ID || null;
                if (!deviceId) {
                  const waitStart = Date.now();
                  while (!window.MP_DEVICE_SESSION_ID && Date.now() - waitStart < 3000) {
                    await new Promise((r) => setTimeout(r, 100));
                  }
                  deviceId = window.MP_DEVICE_SESSION_ID || null;
                  if (!deviceId) {
                    console.warn("[CardPayment] MP_DEVICE_SESSION_ID não populado em 3s — pagamento sem device_id");
                  }
                }

                const { data: payData, error: payErr } = await supabase.functions.invoke(
                  "mercadopago-create-card-token-payment",
                  {
                    body: {
                      order_id: orderId,
                      token: cardFormData.token,
                      payment_method_id: cardFormData.payment_method_id,
                      installments: cardFormData.installments,
                      issuer_id: cardFormData.issuer_id,
                      customer_name:
                        cardFormData.cardholderName ||
                        cardFormData?.payer?.name ||
                        order.customer_name ||
                        "Cliente",
                      customer_email: cardFormData?.payer?.email,
                      customer_cpf:
                        cardFormData?.payer?.identification?.number ||
                        order.customer_cpf ||
                        undefined,
                      device_id: deviceId,
                    },
                  }
                );

                if (payErr || !payData?.success) {
                  let msg = payData?.error;
                  if (!msg && payErr) {
                    try {
                      const ctxBody = await (payErr as any)?.context?.json?.();
                      msg = ctxBody?.error;
                    } catch { /* ignore */ }
                  }
                  setErrorMsg(msg || "Não foi possível processar o pagamento.");
                  setProcessing(false);
                  toast.error("Pagamento recusado", { description: msg });
                  return Promise.reject(new Error(msg || "rejected"));
                }

                const status = payData.mp_status as string;
                if (status === "approved") {
                  setResultStatus("approved");
                  setTimeout(() => navigate(`/menu/${slugOrId}/pedido/${orderId}`), 1500);
                } else if (status === "in_process" || status === "pending" || status === "authorized") {
                  setResultStatus("in_process");
                  setTimeout(() => navigate(`/menu/${slugOrId}/pedido/${orderId}`), 2500);
                } else {
                  setResultStatus("rejected");
                  setErrorMsg(payData.mp_status_detail || "Pagamento recusado pela operadora.");
                }
                setProcessing(false);
                return Promise.resolve();
              } catch (e: any) {
                setProcessing(false);
                setErrorMsg(e?.message || "Erro inesperado.");
                return Promise.reject(e);
              }
            },
            onError: (err: any) => {
              console.error("[CardBrick error]", err);
            },
          },
        });

        brickControllerRef.current = controller;
      } catch (e: any) {
        if (!cancelled) setErrorMsg(e?.message || "Falha ao iniciar pagamento.");
      }
    };

    init();

    return () => {
      cancelled = true;
      try {
        brickControllerRef.current?.unmount?.();
      } catch { /* ignore */ }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxInstallments, onlineApproved, publicKey, order?.id, primaryColor]);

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

  const isPaid = order.payment_status === "paid" || resultStatus === "approved";

  return (
    <MenuThemeProvider value={{ primaryColor, secondaryColor: primaryColor }}>
      <div
        className="min-h-screen pb-10"
        style={{ backgroundColor: "#fafafa", "--menu-primary": primaryColor } as React.CSSProperties}
      >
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
              <h1 className="text-lg font-bold leading-tight">Pagamento com Cartão</h1>
              <p className="text-xs text-muted-foreground">Pedido #{order.order_number}</p>
            </div>
          </div>

          {/* Aprovado */}
          {isPaid && (
            <Card className="p-8 text-center space-y-4 border-green-200 bg-green-50/50">
              <div className="mx-auto h-20 w-20 rounded-full bg-green-100 flex items-center justify-center">
                <CheckCircle2 className="h-12 w-12 text-green-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-green-700">Pagamento aprovado!</h2>
                <p className="text-sm text-muted-foreground mt-1">Redirecionando para acompanhar seu pedido...</p>
              </div>
              <Loader2 className="h-5 w-5 animate-spin mx-auto text-green-600" />
            </Card>
          )}

          {/* Em análise */}
          {!isPaid && resultStatus === "in_process" && (
            <Card className="p-8 text-center space-y-4 border-amber-200 bg-amber-50/50">
              <div className="mx-auto h-20 w-20 rounded-full bg-amber-100 flex items-center justify-center">
                <Clock className="h-12 w-12 text-amber-600" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-amber-700">Pagamento em análise</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Vamos te avisar assim que for confirmado. Você pode acompanhar pela tela do pedido.
                </p>
              </div>
            </Card>
          )}

          {/* Recusado */}
          {!isPaid && resultStatus === "rejected" && (
            <Card className="p-6 text-center space-y-3 border-destructive/30 bg-destructive/5">
              <XCircle className="h-12 w-12 text-destructive mx-auto" />
              <h2 className="text-lg font-bold">Pagamento recusado</h2>
              {isHighRisk ? (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    O emissor bloqueou esta transação por análise de risco,
                    mesmo que o cartão esteja válido.
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Você pode tentar outro cartão ou pagar com <strong>PIX</strong> (aprovação na hora).
                  </p>
                </div>
              ) : (
                errorMsg && <p className="text-sm text-muted-foreground">{errorMsg}</p>
              )}
              <div className="space-y-2 pt-1">
                <Button
                  onClick={() => navigate(`/menu/${slugOrId}/pagamento/${orderId}`)}
                  className="w-full"
                  style={{ backgroundColor: primaryColor, color: "#fff" }}
                >
                  Pagar com PIX
                </Button>
                <Button
                  onClick={() => { setResultStatus(null); setErrorMsg(null); setBrickReady(false); }}
                  variant="outline"
                  className="w-full"
                >
                  Tentar outro cartão
                </Button>
              </div>
            </Card>
          )}

          {/* Form do brick */}
          {!isPaid && !resultStatus && (
            <>
              {/* Resumo */}
              <Card className="p-4 flex items-center justify-between bg-gradient-to-br from-card to-muted/30">
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5" style={{ color: primaryColor }} />
                  <div>
                    <p className="text-xs text-muted-foreground">Total a pagar</p>
                    <p className="text-2xl font-bold" style={{ color: primaryColor }}>
                      {fmt(Number(order.total_amount))}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-green-600" />
                  Checkout seguro
                </div>
              </Card>

              {!publicKey && !errorMsg && (
                <Card className="p-8 text-center space-y-3">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">Carregando checkout seguro...</p>
                </Card>
              )}

              {errorMsg && !brickReady && (
                <Card className="p-6 text-center space-y-3 border-destructive/30">
                  <XCircle className="h-10 w-10 text-destructive mx-auto" />
                  <p className="text-sm text-destructive">{errorMsg}</p>
                  <Button onClick={backToMenu} variant="outline" className="w-full">
                    Voltar ao cardápio
                  </Button>
                </Card>
              )}

              {/* Container do Brick (renderizado pelo MP SDK) */}
              <Card className={`p-2 ${publicKey ? "block" : "hidden"}`}>
                <div id={brickContainerId} />
                {!brickReady && publicKey && (
                  <div className="py-12 text-center">
                    <Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" />
                  </div>
                )}
              </Card>

              {processing && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processando pagamento...
                </div>
              )}

              {brickReady && (
                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-green-600" />
                  Seus dados são processados com segurança no ambiente de pagamento do restaurante
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </MenuThemeProvider>
  );
}
