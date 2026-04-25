import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useResolvedRestaurant } from "@/hooks/useResolvedRestaurant";
import { isPagarmePaymentApproved, useRestaurantPaymentPublic } from "@/hooks/useRestaurantPaymentPublic";
import { MenuThemeProvider } from "@/contexts/MenuThemeContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Loader2, ArrowLeft, CreditCard, CheckCircle2, XCircle, ShieldCheck, Clock, ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isPaid as isOrderPaid } from "@/lib/payment-channel";
import { dispatchPaymentEvent } from "@/lib/whatsapp-payment-events";

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);

// Pagar.me v5: tokenização direto no browser via REST (POST /core/v5/tokens?appId=PUBLIC_KEY).
// Não usa mais o SDK legado pagarme.js (v4), incompatível com a API v5.
async function tokenizeCardV5(publicKey: string, card: {
  number: string;
  holder_name: string;
  exp_month: number;
  exp_year: number;
  cvv: string;
}): Promise<string> {
  const url = `https://api.pagar.me/core/v5/tokens?appId=${encodeURIComponent(publicKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({ type: "card", card }),
  });
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* ignore */ }
  if (!res.ok) {
    throw new Error(json?.message || json?.errors?.[0]?.message || `Falha ao tokenizar cartão (${res.status})`);
  }
  if (!json?.id) throw new Error("Token do cartão não retornado pela operadora.");
  return json.id as string;
}

/**
 * Gera (ou recupera) um session_id estável por sessão de checkout. A Pagar.me
 * usa esse identificador como sinal forte de device fingerprint, ajudando o
 * antifraude a confiar na transação.
 */
function getOrCreateSessionId(): string {
  try {
    const KEY = "pagarme_card_session_id";
    const existing = sessionStorage.getItem(KEY);
    if (existing && existing.length > 8) return existing;
    const rand = (typeof crypto !== "undefined" && crypto.randomUUID)
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
    const ua = (typeof navigator !== "undefined" ? navigator.userAgent : "").slice(0, 32);
    const sid = `${rand}-${Date.now().toString(36)}-${btoa(ua).replace(/=/g, "").slice(0, 12)}`;
    sessionStorage.setItem(KEY, sid);
    return sid;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

export default function CardPayment() {
  const { slugOrId, orderId } = useParams<{ slugOrId: string; orderId: string }>();
  const navigate = useNavigate();
  const { data: restaurant } = useResolvedRestaurant(slugOrId);
  const { data: paymentConfig } = useRestaurantPaymentPublic(restaurant?.id);
  const primaryColor = restaurant?.theme_primary_color || "#ea580c";
  const maxInstallments = Math.min(Math.max(paymentConfig?.card_installments_max ?? 1, 1), 12);

  const [publicKey, setPublicKey] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [resultStatus, setResultStatus] = useState<"approved" | "in_process" | "rejected" | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cardNumber, setCardNumber] = useState("");
  const [holderName, setHolderName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [cpf, setCpf] = useState("");
  const [installments, setInstallments] = useState("1");

  const { data: order, refetch } = useQuery({
    queryKey: ["card_order", orderId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("id, order_number, total_amount, payment_status, status, customer_name, customer_phone, customer_cpf, customer_email, customer_birthdate, order_type, items, delivery_cep, delivery_street, delivery_number, delivery_complement, delivery_neighborhood, delivery_address, payment_details")
        .eq("id", orderId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!orderId,
    refetchInterval: 5000,
  });

  const lastStatusDetail = (order?.payment_details as any)?.provider_status_detail as string | undefined;
  const lastStatusDetailPt = (order?.payment_details as any)?.provider_status_detail_pt as string | undefined;
  const lastAntifraudReproved = !!(order?.payment_details as any)?.antifraud_reproved;
  const onlineApproved = isPagarmePaymentApproved(paymentConfig);
  const [antifraudReproved, setAntifraudReproved] = useState(false);
  const isHighRisk =
    antifraudReproved ||
    lastAntifraudReproved ||
    lastStatusDetail === "antifraud_reproved" ||
    (errorMsg || "").toLowerCase().includes("segurança") ||
    (errorMsg || "").toLowerCase().includes("seguranca") ||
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

  useEffect(() => {
    if (!order || onlineApproved) return;
    navigate(`/menu/${slugOrId}/pedido/${orderId}`, { replace: true });
  }, [onlineApproved, navigate, order, orderId, slugOrId]);

  useEffect(() => {
    let active = true;
    if (!onlineApproved) return () => { active = false; };
    (async () => {
      try {
        const { data, error } = await supabase.functions.invoke("pagarme-public-key");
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

  useEffect(() => {
    setHolderName(order?.customer_name || "");
    setCpf(order?.customer_cpf || "");
  }, [order?.customer_name, order?.customer_cpf]);

  useEffect(() => {
    if (isOrderPaid(order)) {
      const t = setTimeout(() => navigate(`/menu/${slugOrId}/pedido/${orderId}`), 1500);
      return () => clearTimeout(t);
    }
  }, [navigate, order?.payment_status, orderId, slugOrId]);

  const formatCardNumber = (value: string) => value.replace(/\D/g, "").slice(0, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
  const formatExpiry = (value: string) => value.replace(/\D/g, "").slice(0, 4).replace(/(\d{2})(\d{0,2})/, (_, mm, yy) => yy ? `${mm}/${yy}` : mm);
  const formatCpf = (value: string) => value.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, "$1-$2");

  const handlePay = async () => {
    if (!publicKey || !order) {
      setErrorMsg("Checkout de cartão indisponível no momento.");
      return;
    }

    const digits = cardNumber.replace(/\D/g, "");
    const expiryDigits = expiry.replace(/\D/g, "");
    const cpfDigits = cpf.replace(/\D/g, "");
    const [expMonth, expYear] = [expiryDigits.slice(0, 2), expiryDigits.slice(2, 4)];

    if (digits.length < 13 || expiryDigits.length !== 4 || cvv.replace(/\D/g, "").length < 3 || !holderName.trim() || cpfDigits.length !== 11) {
      setErrorMsg("Preencha os dados do cartão corretamente.");
      return;
    }

    setProcessing(true);
    setErrorMsg(null);

    try {
      const cardToken = await tokenizeCardV5(publicKey, {
        number: digits,
        holder_name: holderName.trim(),
        exp_month: Number(expMonth),
        exp_year: Number(`20${expYear}`),
        cvv: cvv.replace(/\D/g, ""),
      });

      const { data, error } = await supabase.functions.invoke("pagarme-create-card-token-payment", {
        body: {
          order_id: orderId,
          card_token: cardToken,
          installments: Number(installments),
          holder_name: holderName.trim(),
          holder_document: cpfDigits,
          customer_email: (order as any)?.customer_email || undefined,
          customer_birthdate: (order as any)?.customer_birthdate || undefined,
          session_id: getOrCreateSessionId(),
        },
      });

      if (error || !data?.success) {
        const rawMsg = data?.error || error?.message || "Não foi possível processar o pagamento.";
        const lower = String(rawMsg).toLowerCase();
        const code = (data as any)?.code || "";
        if (code === "ANTIFRAUD_REPROVED" || (data as any)?.antifraud_reproved) {
          setAntifraudReproved(true);
          throw new Error(
            "Sua transação foi cancelada por análise de segurança da operadora. Tente outro cartão ou pague via PIX.",
          );
        }
        // Erros de validação da Pagar.me (ex: billing/address obrigatório) devem
        // orientar o cliente a revisar o endereço, em vez de aparecer como recusa.
        if (
          code === "BILLING_INCOMPLETE" ||
          lower.includes("validation") ||
          lower.includes("billing") ||
          lower.includes('"value" is required') ||
          lower.includes('"street" is required') ||
          lower.includes("zip_code") ||
          lower.includes("city") ||
          lower.includes("state") ||
          lower.includes("address")
        ) {
          throw new Error(
            "Endereço de cobrança incompleto. Volte ao checkout e revise CEP, rua, número, bairro, cidade e estado.",
          );
        }
        throw new Error(rawMsg);
      }

      // Sucesso na chamada — pode ainda ter sido reprovado pelo antifraude (status approved=false).
      if ((data as any)?.antifraud_reproved) {
        setAntifraudReproved(true);
        setResultStatus("rejected");
        setErrorMsg("Sua transação foi cancelada por análise de segurança da operadora. Tente outro cartão ou pague via PIX.");
        toast.error("Recusado pela análise de segurança");
        return;
      }

      if (data.payment_status === "paid") {
        setResultStatus("approved");
        toast.success("Pagamento aprovado");
        setTimeout(() => navigate(`/menu/${slugOrId}/pedido/${orderId}`), 1500);
        return;
      }

      if (data.payment_status === "awaiting_payment") {
        setResultStatus("in_process");
        setTimeout(() => navigate(`/menu/${slugOrId}/pedido/${orderId}`), 2500);
        return;
      }

      setResultStatus("rejected");
      setErrorMsg(data.provider_status_detail_pt || data.provider_status_detail || "Pagamento recusado pela operadora.");
      toast.error("Pagamento recusado", { description: data.provider_status_detail_pt || data.provider_status_detail });
      // Dispara WhatsApp "cartão recusado" se houver telefone configurado.
      if (order?.customer_phone && restaurant) {
        void dispatchPaymentEvent({
          trigger: "card_declined",
          order: {
            id: (order as any).id,
            order_number: (order as any).order_number,
            status: (order as any).status,
            order_type: (order as any).order_type,
            customer_name: (order as any).customer_name,
            customer_phone: (order as any).customer_phone,
            total_amount: Number((order as any).total_amount || 0),
            items: (order as any).items,
            delivery_address: (order as any).delivery_address,
            delivery_street: (order as any).delivery_street,
            delivery_number: (order as any).delivery_number,
            delivery_complement: (order as any).delivery_complement,
            delivery_neighborhood: (order as any).delivery_neighborhood,
            delivery_cep: (order as any).delivery_cep,
            payment_method: "card",
            restaurant_id: restaurant.id,
          },
          restaurant: {
            id: restaurant.id,
            slug: restaurant.slug,
            name: restaurant.name,
            phone: (restaurant as any).phone,
          },
          payment: {
            motivo_recusa:
              data.provider_status_detail_pt ||
              data.provider_status_detail ||
              "Pagamento não autorizado pela operadora",
            link_pagamento: `${window.location.origin}/menu/${restaurant.slug || slugOrId}/pagamento/${(order as any).id}`,
          },
        });
      }
    } catch (e: any) {
      setResultStatus("rejected");
      setErrorMsg(e?.message || "Erro inesperado.");
    } finally {
      setProcessing(false);
      refetch();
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

  const isPaid = isOrderPaid(order) || resultStatus === "approved";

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
              {isHighRisk ? (
                <ShieldAlert className="h-12 w-12 text-amber-600 mx-auto" />
              ) : (
                <XCircle className="h-12 w-12 text-destructive mx-auto" />
              )}
              <h2 className="text-lg font-bold">
                {isHighRisk ? "Análise de segurança" : "Pagamento recusado"}
              </h2>
              {isHighRisk ? (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    Sua transação foi cancelada por análise de segurança da operadora,
                    mesmo que o cartão esteja válido. Isso é comum em compras de baixo
                    valor, primeiros pedidos ou quando o cliente está no mesmo IP do estabelecimento.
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
                  onClick={() => { setResultStatus(null); setErrorMsg(null); setAntifraudReproved(false); }}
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

              {errorMsg && !publicKey && (
                <Card className="p-6 text-center space-y-3 border-destructive/30">
                  <XCircle className="h-10 w-10 text-destructive mx-auto" />
                  <p className="text-sm text-destructive">{errorMsg}</p>
                  <Button onClick={backToMenu} variant="outline" className="w-full">
                    Voltar ao cardápio
                  </Button>
                </Card>
              )}

              <Card className={`p-4 space-y-4 ${publicKey ? "block" : "hidden"}`}>
                <>
                    <div className="space-y-2">
                      <Label htmlFor="holderName">Nome no cartão</Label>
                      <Input id="holderName" value={holderName} onChange={(e) => setHolderName(e.target.value)} placeholder="Como está no cartão" />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="cardNumber">Número do cartão</Label>
                      <Input id="cardNumber" inputMode="numeric" value={cardNumber} onChange={(e) => setCardNumber(formatCardNumber(e.target.value))} placeholder="0000 0000 0000 0000" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="expiry">Validade</Label>
                        <Input id="expiry" inputMode="numeric" value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} placeholder="MM/AA" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="cvv">CVV</Label>
                        <Input id="cvv" inputMode="numeric" value={cvv} onChange={(e) => setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="123" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label htmlFor="cpf">CPF do titular</Label>
                        <Input id="cpf" inputMode="numeric" value={cpf} onChange={(e) => setCpf(formatCpf(e.target.value))} placeholder="000.000.000-00" />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="installments">Parcelas</Label>
                        <select
                          id="installments"
                          value={installments}
                          onChange={(e) => setInstallments(e.target.value)}
                          className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background"
                        >
                          {Array.from({ length: maxInstallments }, (_, index) => index + 1).map((value) => (
                            <option key={value} value={String(value)}>{value}x</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {errorMsg && (
                      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
                        {errorMsg}
                      </div>
                    )}
                    <Button onClick={handlePay} className="w-full" disabled={processing}>
                      {processing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processando...</> : "Pagar agora"}
                    </Button>
                  </>
              </Card>

              {processing && (
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Processando pagamento...
                </div>
              )}

              {publicKey && (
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
