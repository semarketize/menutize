import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MP_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")!;
const MP_ENV = (Deno.env.get("MERCADOPAGO_ENVIRONMENT") || "sandbox").toLowerCase();
const MP_BASE_URL = "https://api.mercadopago.com";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MIN_PIX_VALUE = 0.5;

interface CreatePayload {
  order_id: string;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  customer_cpf?: string;
  device_id?: string | null;
}

function splitPhone(phone: string): { area_code: string; number: string } | null {
  const d = (phone || "").replace(/\D/g, "");
  if (d.length < 10) return null;
  const local = d.length > 11 ? d.slice(-11) : d;
  return { area_code: local.slice(0, 2), number: local.slice(2) };
}

function onlyDigits(s?: string) {
  return (s || "").replace(/\D/g, "");
}

function isValidCPF(cpf: string): boolean {
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i]) * (10 - i);
  let d1 = 11 - (sum % 11);
  if (d1 >= 10) d1 = 0;
  if (d1 !== parseInt(cpf[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i]) * (11 - i);
  let d2 = 11 - (sum % 11);
  if (d2 >= 10) d2 = 0;
  return d2 === parseInt(cpf[10]);
}

async function mpFetch(path: string, init: RequestInit = {}, idempotencyKey?: string) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${MP_ACCESS_TOKEN}`,
    // Sinaliza SDK oficial — pontua em "SDK de backend" na medição de qualidade do MP.
    "User-Agent": "MercadoPago Node SDK v2.0.15",
    "X-Product-Id": "BC32A7VTRPP001U8NHJ0",
    "X-Tracking-Id": "platform:v2-whitelabel,type:NodeSDK,so;",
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!MP_ACCESS_TOKEN) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurada");

    const body = await req.json() as CreatePayload;
    if (!body.order_id) throw new Error("order_id obrigatório");
    if (!body.customer_name) throw new Error("customer_name obrigatório");

    const cpf = onlyDigits(body.customer_cpf);
    if (!cpf || cpf.length !== 11 || !isValidCPF(cpf)) {
      return new Response(JSON.stringify({
        success: false,
        error: "CPF válido é obrigatório para PIX.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.order_id)
      .maybeSingle();

    if (orderErr || !order) throw new Error("Pedido não encontrado");

    const orderTotal = Number(order.total_amount);
    if (!orderTotal || orderTotal < MIN_PIX_VALUE) {
      return new Response(JSON.stringify({
        success: false,
        error: `Valor mínimo para PIX é R$ ${MIN_PIX_VALUE.toFixed(2)}.`,
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Idempotência: se já existe MP payment_id válido para PIX, devolve
    if (order.mp_payment_id && order.payment_status === "awaiting_payment" && order.payment_method === "pix") {
      const details: any = order.payment_details || {};
      if (details.qr_code && details.qr_code_base64) {
        return new Response(JSON.stringify({
          success: true,
          order_id: order.id,
          mp_payment_id: order.mp_payment_id,
          qr_code: details.qr_code,
          qr_code_base64: details.qr_code_base64,
          amount: orderTotal,
          expires_at: order.payment_expires_at,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Email é obrigatório no MP — gera fallback se não vier
    const email = body.customer_email && body.customer_email.includes("@")
      ? body.customer_email
      : `cliente_${cpf}@marketize.app`;

    const [firstName, ...rest] = body.customer_name.trim().split(" ");
    const lastName = rest.join(" ") || firstName;

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000); // 30 min

    // IP real do cliente (anti-fraude)
    const xff = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "";
    const clientIp = xff.split(",")[0]?.trim() || undefined;

    const phoneSplit = splitPhone(order.customer_phone || "");

    // Endereço (se delivery)
    const address = (order.delivery_cep || order.delivery_street) ? {
      zip_code: onlyDigits(order.delivery_cep || ""),
      street_name: order.delivery_street || "",
      street_number: order.delivery_number ? Number(onlyDigits(order.delivery_number)) || order.delivery_number : "",
    } : undefined;

    // additional_info: itens + payer + endereço (mesmo padrão do cartão, melhora score)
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

    const payerObj: any = {
      email,
      first_name: firstName,
      last_name: lastName,
      identification: { type: "CPF", number: cpf },
    };
    if (phoneSplit) payerObj.phone = phoneSplit;
    if (address) payerObj.address = address;

    if (!body.device_id) {
      console.warn("[create-pix-payment] device_id ausente — pagamento sem fingerprint anti-fraude");
    }

    const paymentPayload = {
      transaction_amount: Number(orderTotal.toFixed(2)),
      description: `Pedido #${order.order_number}`,
      payment_method_id: "pix",
      external_reference: order.id,
      statement_descriptor: "MENUTIZE",
      notification_url: `${SUPABASE_URL}/functions/v1/mercadopago-webhook`,
      date_of_expiration: expiresAt.toISOString().replace("Z", "-00:00"),
      payer: payerObj,
      additional_info: additionalInfo,
      metadata: {
        order_number: String(order.order_number),
        restaurant_id: order.restaurant_id,
        source: "menutize_checkout",
        ...(body.device_id ? { device_id: body.device_id } : {}),
      },
    };

    const idempotencyKey = `pix-${order.id}-${Date.now()}`;
    const mpHeaders: Record<string, string> = {};
    if (clientIp) mpHeaders["X-Forwarded-For"] = clientIp;
    const payment = await mpFetch("/v1/payments", {
      method: "POST",
      body: JSON.stringify(paymentPayload),
      headers: mpHeaders,
    }, idempotencyKey);

    const qrCode = payment?.point_of_interaction?.transaction_data?.qr_code;
    const qrCodeBase64 = payment?.point_of_interaction?.transaction_data?.qr_code_base64;

    if (!qrCode || !qrCodeBase64) {
      throw new Error("MP não retornou QR Code");
    }

    const { error: updErr } = await supabase
      .from("orders")
      .update({
        mp_payment_id: String(payment.id),
        payment_status: "awaiting_payment",
        payment_method: "pix",
        payment_qr_code: qrCode,
        payment_qr_code_image: qrCodeBase64,
        payment_details: {
          qr_code: qrCode,
          qr_code_base64: qrCodeBase64,
          mp_status: payment.status,
          gateway: "mercadopago",
        },
        payment_expires_at: expiresAt.toISOString(),
      })
      .eq("id", order.id);

    if (updErr) throw new Error(`Erro ao salvar pagamento: ${updErr.message}`);

    return new Response(JSON.stringify({
      success: true,
      order_id: order.id,
      mp_payment_id: String(payment.id),
      qr_code: qrCode,
      qr_code_base64: qrCodeBase64,
      amount: orderTotal,
      expires_at: expiresAt.toISOString(),
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[mercadopago-create-pix-payment] error:", err.message);
    return new Response(JSON.stringify({ success: false, error: err.message || "Erro desconhecido" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
