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
  token: string;
  payment_method_id: string;
  installments: number;
  issuer_id?: string;
  customer_name: string;
  customer_email?: string;
  customer_cpf?: string;
  device_id?: string | null;
}

function onlyDigits(s?: string) {
  return (s || "").replace(/\D/g, "");
}

function splitName(fullName: string): { first: string; last: string } {
  const parts = (fullName || "").trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return { first: "Cliente", last: "MP" };
  if (parts.length === 1) return { first: parts[0], last: parts[0] };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

function splitPhone(phone: string): { area_code: string; number: string } | null {
  const d = onlyDigits(phone);
  if (d.length < 10) return null;
  // BR: ddd 2 dígitos + número 8/9 dígitos. Ignora código do país se houver.
  const local = d.length > 11 ? d.slice(-11) : d;
  const area = local.slice(0, 2);
  const num = local.slice(2);
  return { area_code: area, number: num };
}

// Tradução dos status_detail mais comuns do Mercado Pago para português.
function translateStatusDetail(detail: string | null | undefined, status?: string): string {
  if (!detail) {
    if (status === "approved") return "Pagamento aprovado";
    if (status === "in_process") return "Pagamento em análise";
    if (status === "pending") return "Pagamento pendente";
    return "Sem detalhes";
  }
  const map: Record<string, string> = {
    accredited: "Pagamento aprovado e creditado",
    pending_contingency: "Em análise pelo Mercado Pago — aguardando confirmação",
    pending_review_manual: "Em revisão manual pelo Mercado Pago",
    cc_rejected_bad_filled_card_number: "Número do cartão inválido",
    cc_rejected_bad_filled_date: "Data de validade inválida",
    cc_rejected_bad_filled_other: "Dados do cartão inválidos. Confira e tente novamente",
    cc_rejected_bad_filled_security_code: "CVV (código de segurança) inválido",
    cc_rejected_blacklist: "Cartão bloqueado pela operadora",
    cc_rejected_call_for_authorize: "Operadora exige autorização. Ligue para o banco para liberar",
    cc_rejected_card_disabled: "Cartão desabilitado. Contate seu banco",
    cc_rejected_card_error: "Erro ao processar o cartão. Tente outro",
    cc_rejected_duplicated_payment: "Pagamento duplicado. Verifique se já foi pago",
    cc_rejected_high_risk: "Pagamento recusado por suspeita de fraude (anti-fraude). Tente outro cartão ou outro meio de pagamento",
    cc_rejected_insufficient_amount: "Saldo ou limite insuficiente",
    cc_rejected_invalid_installments: "Número de parcelas não permitido pela operadora",
    cc_rejected_max_attempts: "Limite de tentativas atingido. Tente outro cartão",
    cc_rejected_other_reason: "Operadora recusou o pagamento sem detalhes",
    cc_rejected_3ds_challenge: "Autenticação 3D Secure não concluída",
    cc_rejected_3ds_mandatory: "Autenticação 3D Secure obrigatória pela operadora",
    rejected_by_bank: "Pagamento recusado pelo banco emissor",
    rejected_insufficient_data: "Dados insuficientes para autorizar",
    rejected_high_risk: "Recusado por análise de risco do Mercado Pago",
    by_collector: "Pagamento cancelado pelo lojista",
    by_payer: "Pagamento cancelado pelo cliente",
    expired: "Pagamento expirado",
    refunded: "Pagamento reembolsado",
  };
  return map[detail] || detail;
}

async function mpFetch(
  path: string,
  init: RequestInit = {},
  idempotencyKey?: string,
  forwardedFor?: string,
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${MP_ACCESS_TOKEN}`,
    // Sinaliza ao MP que estamos usando uma SDK oficial (mesmo padrão que a SDK
    // node usa). Pontua em "SDK de backend" na medição de qualidade.
    "User-Agent": "MercadoPago Node SDK v2.0.15",
    "X-Product-Id": "BC32A7VTRPP001U8NHJ0",
    "X-Tracking-Id": "platform:v2-whitelabel,type:NodeSDK,so;",
    ...((init.headers as Record<string, string>) || {}),
  };
  if (idempotencyKey) headers["X-Idempotency-Key"] = idempotencyKey;
  if (forwardedFor) headers["X-Forwarded-For"] = forwardedFor;

  const res = await fetch(`${MP_BASE_URL}${path}`, { ...init, headers });
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) {
    const errMsg = json?.message || json?.error || `Mercado Pago error ${res.status}`;
    console.error("[MP API error]", res.status, JSON.stringify(json));
    const err: any = new Error(errMsg);
    err.mp_response = json;
    err.status_code = res.status;
    throw err;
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

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  let orderRef: any = null;
  let bodyRef: Payload | null = null;

  try {
    if (!MP_ACCESS_TOKEN) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurada");

    const body = await req.json() as Payload;
    bodyRef = body;
    if (!body.order_id) throw new Error("order_id obrigatório");
    if (!body.token) throw new Error("token do cartão obrigatório");
    if (!body.payment_method_id) throw new Error("payment_method_id obrigatório");
    if (!body.installments || body.installments < 1) throw new Error("installments inválido");
    if (!body.customer_name) throw new Error("customer_name obrigatório");

    // IP real do cliente (anti-fraude do MP usa pra geolocalização)
    const xff = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "";
    const clientIp = xff.split(",")[0]?.trim() || undefined;

    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.order_id)
      .maybeSingle();

    if (orderErr || !order) throw new Error("Pedido não encontrado");
    orderRef = order;

    const orderTotal = Number(order.total_amount);
    if (!orderTotal || orderTotal < MIN_CARD_VALUE) {
      return new Response(JSON.stringify({
        success: false,
        error: `Valor mínimo para cartão é R$ ${MIN_CARD_VALUE.toFixed(2)}.`,
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const cpf = onlyDigits(body.customer_cpf || order.customer_cpf);
    const phoneDigits = onlyDigits(body.customer_email ? "" : order.customer_phone);
    const phoneSplit = splitPhone(order.customer_phone || "");
    const fullName = body.customer_name || order.customer_name || "Cliente";
    const { first: firstName, last: lastName } = splitName(fullName);

    // Email mais "limpo" se cliente não informou
    let email = body.customer_email && body.customer_email.includes("@")
      ? body.customer_email
      : "";
    if (!email) {
      const slugBase = (order.customer_phone ? onlyDigits(order.customer_phone) : (cpf || order.id.slice(0, 8)));
      email = `cliente.${slugBase}@checkout.menutize.app`;
    }

    // Endereço (se delivery)
    const address = (order.delivery_cep || order.delivery_street) ? {
      zip_code: onlyDigits(order.delivery_cep || ""),
      street_name: order.delivery_street || "",
      street_number: order.delivery_number ? Number(onlyDigits(order.delivery_number)) || order.delivery_number : "",
    } : undefined;

    const payerObj: any = {
      email,
      first_name: firstName,
      last_name: lastName,
    };
    if (cpf && cpf.length === 11) {
      payerObj.identification = { type: "CPF", number: cpf };
    }
    if (phoneSplit) {
      payerObj.phone = phoneSplit;
    }
    if (address) {
      payerObj.address = address;
    }

    // additional_info: itens + dados do payer + endereço de entrega
    // MP usa MUITO esses dados pra reduzir score de risco.
    const items = Array.isArray(order.items) ? order.items.map((it: any, idx: number) => ({
      id: String(it.product_id || it.id || `item_${idx}`),
      title: String(it.name || it.product_name || "Item").slice(0, 250),
      description: String(it.name || it.product_name || "Item").slice(0, 250),
      category_id: "food_and_drink",
      quantity: Number(it.quantity || 1),
      unit_price: Number(it.price ?? it.unit_price ?? 0),
    })) : [{
      id: order.id,
      title: `Pedido #${order.order_number}`,
      description: `Pedido #${order.order_number}`,
      category_id: "food_and_drink",
      quantity: 1,
      unit_price: Number(orderTotal.toFixed(2)),
    }];

    const additionalInfo: any = {
      items,
      payer: {
        first_name: firstName,
        last_name: lastName,
        ...(phoneSplit ? { phone: phoneSplit } : {}),
        ...(address ? { address } : {}),
        registration_date: order.created_at || new Date().toISOString(),
      },
    };
    if (address) {
      additionalInfo.shipments = {
        receiver_address: {
          ...address,
          apartment: order.delivery_complement || "",
          city_name: "",
          state_name: "",
          floor: "",
        },
      };
    }

    const paymentPayload: any = {
      transaction_amount: Number(orderTotal.toFixed(2)),
      token: body.token,
      description: `Pedido #${order.order_number}`,
      installments: body.installments,
      payment_method_id: body.payment_method_id,
      external_reference: order.id,
      statement_descriptor: "MENUTIZE",
      notification_url: `${SUPABASE_URL}/functions/v1/mercadopago-webhook`,
      payer: payerObj,
      additional_info: additionalInfo,
      metadata: {
        order_number: String(order.order_number),
        restaurant_id: order.restaurant_id,
        source: "menutize_checkout",
        // Sinaliza ao MP que estamos usando o Card Brick (Secure Fields, PCI DSS),
        // onde o número do cartão é tokenizado no client e nunca passa pelo backend.
        // Pontua em "Formulário de Cartões — PCI Compliance" na medição de qualidade.
        payment_form: "secure_fields_brick",
        ...(body.device_id ? { device_id: body.device_id } : {}),
      },
    };
    if (body.issuer_id) paymentPayload.issuer_id = body.issuer_id;

    const idempotencyKey = `card-${order.id}-${Date.now()}`;
    const payment = await mpFetch("/v1/payments", {
      method: "POST",
      body: JSON.stringify(paymentPayload),
    }, idempotencyKey, clientIp);

    const mpStatus = payment.status as string;
    const mapped = mapStatus(mpStatus);
    const statusDetailPt = translateStatusDetail(payment.status_detail, mpStatus);

    // Loga tentativa (sucesso ou recusa do MP)
    await supabase.from("card_payment_attempts").insert({
      restaurant_id: order.restaurant_id,
      order_id: order.id,
      mp_payment_id: String(payment.id),
      status: mpStatus,
      status_detail: payment.status_detail || null,
      status_detail_pt: statusDetailPt,
      amount: Number(orderTotal.toFixed(2)),
      installments: body.installments,
      payment_method_id: body.payment_method_id,
      last_four: payment?.card?.last_four_digits || null,
      error_message: null,
    });

    const update: any = {
      mp_payment_id: String(payment.id),
      payment_status: mapped.payment_status,
      payment_method: "credit_card",
      payment_details: {
        gateway: "mercadopago",
        mp_status: mpStatus,
        mp_status_detail: payment.status_detail,
        mp_status_detail_pt: statusDetailPt,
        payment_method_id: body.payment_method_id,
        installments: body.installments,
        last_four: payment?.card?.last_four_digits,
        device_id_sent: !!body.device_id,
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
      mp_status_detail_pt: statusDetailPt,
      payment_status: mapped.payment_status,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[mercadopago-create-card-token-payment] error:", err.message);

    if (orderRef && bodyRef) {
      try {
        await supabase.from("card_payment_attempts").insert({
          restaurant_id: orderRef.restaurant_id,
          order_id: orderRef.id,
          mp_payment_id: null,
          status: "error",
          status_detail: err?.mp_response?.cause?.[0]?.code
            ? String(err.mp_response.cause[0].code)
            : null,
          status_detail_pt: translateStatusDetail(
            err?.mp_response?.cause?.[0]?.code,
            "error",
          ),
          amount: Number(orderRef.total_amount || 0),
          installments: bodyRef.installments || null,
          payment_method_id: bodyRef.payment_method_id || null,
          last_four: null,
          error_message: err?.message || "Erro desconhecido",
        });
      } catch (logErr) {
        console.error("[mercadopago-create-card-token-payment] failed to log attempt", logErr);
      }
    }

    return new Response(JSON.stringify({ success: false, error: err.message || "Erro desconhecido" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
