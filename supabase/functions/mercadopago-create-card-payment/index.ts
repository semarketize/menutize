import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MP_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")!;
const MP_BASE_URL = "https://api.mercadopago.com";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MIN_CARD_VALUE = 1; // MP aceita valores menores que Asaas

interface CreatePayload {
  order_id: string;
  customer_name: string;
  customer_email?: string;
  customer_phone?: string;
  customer_cpf?: string;
  success_url?: string;
  failure_url?: string;
  pending_url?: string;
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!MP_ACCESS_TOKEN) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurada");

    const body = await req.json() as CreatePayload;
    if (!body.order_id) throw new Error("order_id obrigatório");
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

    // Idempotência
    if (order.mp_preference_id && order.payment_status === "awaiting_payment" && order.payment_method === "credit_card") {
      const details: any = order.payment_details || {};
      if (details.init_point) {
        return new Response(JSON.stringify({
          success: true,
          order_id: order.id,
          mp_preference_id: order.mp_preference_id,
          init_point: details.init_point,
          amount: orderTotal,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    const cpf = onlyDigits(body.customer_cpf);
    const email = body.customer_email && body.customer_email.includes("@")
      ? body.customer_email
      : `cliente_${cpf || order.id.slice(0, 8)}@marketize.app`;

    const [firstName, ...rest] = body.customer_name.trim().split(" ");
    const lastName = rest.join(" ") || firstName;

    // Cria preferência (Checkout Pro / redirect flow para cartão)
    const preferencePayload: any = {
      items: [{
        id: order.id,
        title: `Pedido #${order.order_number}`,
        quantity: 1,
        unit_price: Number(orderTotal.toFixed(2)),
        currency_id: "BRL",
      }],
      payer: {
        name: firstName,
        surname: lastName,
        email,
        ...(cpf && cpf.length === 11 ? {
          identification: { type: "CPF", number: cpf },
        } : {}),
      },
      payment_methods: {
        excluded_payment_types: [
          { id: "ticket" },
          { id: "atm" },
          { id: "bank_transfer" }, // PIX é tratado por outra function
        ],
        installments: 12,
      },
      external_reference: order.id,
      statement_descriptor: "MARKETIZE",
      expires: true,
      expiration_date_to: new Date(Date.now() + 30 * 60 * 1000).toISOString().replace("Z", "-00:00"),
    };

    if (body.success_url || body.failure_url || body.pending_url) {
      preferencePayload.back_urls = {
        success: body.success_url || "",
        failure: body.failure_url || body.success_url || "",
        pending: body.pending_url || body.success_url || "",
      };
      preferencePayload.auto_return = "approved";
    }

    const idempotencyKey = `pref-${order.id}-${Date.now()}`;
    const preference = await mpFetch("/checkout/preferences", {
      method: "POST",
      body: JSON.stringify(preferencePayload),
    }, idempotencyKey);

    const initPoint: string = preference.init_point || preference.sandbox_init_point;
    if (!initPoint) throw new Error("MP não retornou URL de pagamento");

    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    const { error: updErr } = await supabase
      .from("orders")
      .update({
        mp_preference_id: preference.id,
        payment_status: "awaiting_payment",
        payment_method: "credit_card",
        payment_details: {
          init_point: initPoint,
          sandbox_init_point: preference.sandbox_init_point,
          mp_preference_id: preference.id,
          gateway: "mercadopago",
        },
        payment_expires_at: expiresAt,
      })
      .eq("id", order.id);

    if (updErr) throw new Error(`Erro ao salvar pagamento: ${updErr.message}`);

    return new Response(JSON.stringify({
      success: true,
      order_id: order.id,
      mp_preference_id: preference.id,
      init_point: initPoint,
      amount: orderTotal,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[mercadopago-create-card-payment] error:", err.message);
    return new Response(JSON.stringify({ success: false, error: err.message || "Erro desconhecido" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
