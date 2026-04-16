import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MP_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")!;
const MP_BASE_URL = "https://api.mercadopago.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MIN_CARD_VALUE = 1;

interface Payload {
  order_id: string;
  token: string;                 // card_token gerado no frontend (Card Brick)
  payment_method_id: string;     // visa, master, amex, elo, hipercard...
  installments: number;
  issuer_id?: string;
  customer_name: string;
  customer_email?: string;
  customer_cpf?: string;
}

function onlyDigits(s?: string) {
  return (s || "").replace(/\D/g, "");
}

async function mpFetch(path: string, init: RequestInit = {}, idempotencyKey?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${MP_ACCESS_TOKEN}`,
    ...((init.headers as Record<string, string>) || {}),
  };
  if (idempotencyKey) headers["X-Idempotency-Key"] = idempotencyKey;

  const res = await fetch(`${MP_BASE_URL}${path}`, { ...init, headers });
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) {
    const errMsg = json?.message || json?.error || `Mercado Pago error ${res.status}`;
    console.error("[MP API error]", res.status, JSON.stringify(json));
    throw new Error(errMsg);
  }
  return json;
}

function mapStatus(mpStatus: string): { payment_status: string; order_status?: string } {
  switch (mpStatus) {
    case "approved":
      return { payment_status: "paid", order_status: "confirmed" };
    case "rejected":
    case "cancelled":
      return { payment_status: "failed", order_status: "cancelled" };
    case "refunded":
    case "charged_back":
      return { payment_status: "refunded" };
    default:
      return { payment_status: "awaiting_payment" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!MP_ACCESS_TOKEN) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurada");

    const body = await req.json() as Payload;
    if (!body.order_id) throw new Error("order_id obrigatório");
    if (!body.token) throw new Error("token do cartão obrigatório");
    if (!body.payment_method_id) throw new Error("payment_method_id obrigatório");
    if (!body.installments || body.installments < 1) throw new Error("installments inválido");
    if (!body.customer_name) throw new Error("customer_name obrigatório");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.order_id)
      .maybeSingle();

    if (orderErr || !order) throw new Error("Pedido não encontrado");

    const orderTotal = Number(order.total_amount);
    if (!orderTotal || orderTotal < MIN_CARD_VALUE) {
      return new Response(JSON.stringify({
        success: false,
        error: `Valor mínimo para cartão é R$ ${MIN_CARD_VALUE.toFixed(2)}.`,
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const cpf = onlyDigits(body.customer_cpf);
    const email = body.customer_email && body.customer_email.includes("@")
      ? body.customer_email
      : `cliente_${cpf || order.id.slice(0, 8)}@marketize.app`;

    const paymentPayload: any = {
      transaction_amount: Number(orderTotal.toFixed(2)),
      token: body.token,
      description: `Pedido #${order.order_number}`,
      installments: body.installments,
      payment_method_id: body.payment_method_id,
      external_reference: order.id,
      statement_descriptor: "MARKETIZE",
      payer: {
        email,
        ...(cpf && cpf.length === 11 ? {
          identification: { type: "CPF", number: cpf },
        } : {}),
      },
    };
    if (body.issuer_id) paymentPayload.issuer_id = body.issuer_id;

    const idempotencyKey = `card-${order.id}-${Date.now()}`;
    const payment = await mpFetch("/v1/payments", {
      method: "POST",
      body: JSON.stringify(paymentPayload),
    }, idempotencyKey);

    const mpStatus = payment.status as string;
    const mapped = mapStatus(mpStatus);

    const update: any = {
      mp_payment_id: String(payment.id),
      payment_status: mapped.payment_status,
      payment_method: "credit_card",
      payment_details: {
        gateway: "mercadopago",
        mp_status: mpStatus,
        mp_status_detail: payment.status_detail,
        payment_method_id: body.payment_method_id,
        installments: body.installments,
        last_four: payment?.card?.last_four_digits,
      },
    };
    if (mapped.order_status) update.status = mapped.order_status;
    if (mapped.payment_status === "paid") update.paid_at = new Date().toISOString();

    const { error: updErr } = await supabase
      .from("orders")
      .update(update)
      .eq("id", order.id);

    if (updErr) throw new Error(`Erro ao salvar pagamento: ${updErr.message}`);

    return new Response(JSON.stringify({
      success: true,
      order_id: order.id,
      mp_payment_id: String(payment.id),
      mp_status: mpStatus,
      mp_status_detail: payment.status_detail,
      payment_status: mapped.payment_status,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[mercadopago-create-card-token-payment] error:", err.message);
    return new Response(JSON.stringify({ success: false, error: err.message || "Erro desconhecido" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
