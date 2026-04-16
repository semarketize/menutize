import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const ASAAS_API_KEY = Deno.env.get("ASAAS_API_KEY")!;
const ASAAS_ENV = (Deno.env.get("ASAAS_ENVIRONMENT") || "sandbox").toLowerCase();
const ASAAS_BASE_URL = ASAAS_ENV === "production"
  ? "https://api.asaas.com/v3"
  : "https://api-sandbox.asaas.com/v3";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Valor mínimo para cobrança via cartão no Asaas
const MIN_CARD_VALUE = 3;

interface CreatePayload {
  order_id: string;
  customer_name: string;
  customer_phone?: string;
  customer_cpf?: string;
  success_url?: string;
}

async function asaasFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${ASAAS_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "access_token": ASAAS_API_KEY,
      "User-Agent": "Marketize/1.0",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) {
    const errMsg = json?.errors?.[0]?.description || json?.message || `Asaas error ${res.status}`;
    throw new Error(errMsg);
  }
  return json;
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

function isDomainError(msg: string): boolean {
  const m = (msg || "").toLowerCase();
  return m.includes("domínio") || m.includes("dominio") || m.includes("domain") ||
    (m.includes("site") && m.includes("cadastr"));
}

function friendlyAsaasError(msg: string): string {
  const m = (msg || "").toLowerCase();
  if (m.includes("valor mínimo") || m.includes("minimum value") || m.includes("menor que")) {
    return `Valor mínimo para cartão é R$ ${MIN_CARD_VALUE.toFixed(2).replace(".", ",")}.`;
  }
  if (isDomainError(msg)) {
    return "Não foi possível criar o pagamento. Verifique o cadastro de domínio no painel Asaas.";
  }
  if (m.includes("cpf") || m.includes("cnpj")) return "CPF/CNPJ inválido. Verifique e tente novamente.";
  if (m.includes("e-mail") || m.includes("email")) return "E-mail inválido.";
  if (m.includes("telefone") || m.includes("phone")) return "Telefone inválido.";
  if (m.includes("recus") || m.includes("declined")) return "Cartão recusado pela operadora. Tente outro cartão ou método.";
  return msg;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!ASAAS_API_KEY) throw new Error("ASAAS_API_KEY não configurada");

    const body = await req.json() as CreatePayload;
    if (!body.order_id) throw new Error("order_id obrigatório");
    if (!body.customer_name) throw new Error("customer_name obrigatório");

    const cpfCnpj = onlyDigits(body.customer_cpf);
    if (!cpfCnpj) {
      return new Response(JSON.stringify({
        success: false,
        error: "CPF é obrigatório para pagamento com cartão.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (cpfCnpj.length !== 11 && cpfCnpj.length !== 14) {
      return new Response(JSON.stringify({
        success: false,
        error: "CPF deve ter 11 dígitos ou CNPJ 14 dígitos.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (cpfCnpj.length === 11 && !isValidCPF(cpfCnpj)) {
      return new Response(JSON.stringify({
        success: false,
        error: "CPF inválido. Verifique os dígitos.",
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
    if (!orderTotal || orderTotal < MIN_CARD_VALUE) {
      await supabase
        .from("orders")
        .update({ payment_status: "failed", status: "cancelled" })
        .eq("id", order.id);
      return new Response(JSON.stringify({
        success: false,
        error: `Valor mínimo para cartão é R$ ${MIN_CARD_VALUE.toFixed(2).replace(".", ",")}. Adicione mais itens.`,
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Idempotência: se já existe cobrança aguardando, devolve a mesma
    if (order.asaas_payment_id && order.payment_status === "awaiting_payment" && order.payment_method === "credit_card") {
      const details: any = order.payment_details || {};
      if (details.invoice_url) {
        return new Response(JSON.stringify({
          success: true,
          order_id: order.id,
          asaas_payment_id: order.asaas_payment_id,
          invoice_url: details.invoice_url,
          amount: orderTotal,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // 1) Criar/buscar cliente
    let customerId = order.asaas_customer_id;
    if (!customerId) {
      const phone = onlyDigits(body.customer_phone);
      let existing: any = null;
      try {
        const search = await asaasFetch(`/customers?cpfCnpj=${encodeURIComponent(cpfCnpj)}`);
        if (search?.data?.length) existing = search.data[0];
      } catch { /* ignore */ }

      if (existing) {
        customerId = existing.id;
      } else {
        const customerPayload: any = {
          name: body.customer_name.trim().substring(0, 100),
          cpfCnpj,
        };
        if (phone) customerPayload.mobilePhone = phone;
        const created = await asaasFetch("/customers", {
          method: "POST",
          body: JSON.stringify(customerPayload),
        });
        customerId = created.id;
      }
    }

    // 2) Criar cobrança CREDIT_CARD (sem dados do cartão — captura via invoiceUrl)
    const dueDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h
    const dueDateStr = dueDate.toISOString().split("T")[0];

    const paymentPayload: any = {
      customer: customerId,
      billingType: "CREDIT_CARD",
      value: orderTotal,
      dueDate: dueDateStr,
      description: `Pedido #${order.order_number}`,
      externalReference: order.id,
    };

    // Callback URL para retorno após pagamento (Asaas redirect flow)
    if (body.success_url) {
      paymentPayload.callback = {
        successUrl: body.success_url,
        autoRedirect: true,
      };
    }

    let payment: any;
    try {
      payment = await asaasFetch("/payments", {
        method: "POST",
        body: JSON.stringify(paymentPayload),
      });
    } catch (firstErr: any) {
      // Se for erro de domínio não cadastrado, refaz sem o callback
      if (paymentPayload.callback && isDomainError(firstErr.message)) {
        console.warn("[asaas-create-card-payment] Domínio não cadastrado no Asaas. Retentando sem callback.successUrl.");
        delete paymentPayload.callback;
        payment = await asaasFetch("/payments", {
          method: "POST",
          body: JSON.stringify(paymentPayload),
        });
      } else {
        throw firstErr;
      }
    }

    const invoiceUrl: string = payment.invoiceUrl || payment.bankSlipUrl || "";
    if (!invoiceUrl) throw new Error("Asaas não retornou URL de pagamento");

    // 3) Atualizar pedido
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString(); // 30 min para concluir

    const { error: updErr } = await supabase
      .from("orders")
      .update({
        asaas_payment_id: payment.id,
        asaas_customer_id: customerId,
        payment_status: "awaiting_payment",
        payment_method: "credit_card",
        payment_details: { invoice_url: invoiceUrl, asaas_status: payment.status },
        payment_expires_at: expiresAt,
      })
      .eq("id", order.id);

    if (updErr) throw new Error(`Erro ao salvar pagamento: ${updErr.message}`);

    return new Response(JSON.stringify({
      success: true,
      order_id: order.id,
      asaas_payment_id: payment.id,
      invoice_url: invoiceUrl,
      amount: orderTotal,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    const friendly = friendlyAsaasError(err.message || "Erro desconhecido");
    console.error("[asaas-create-card-payment] error:", err.message);
    return new Response(JSON.stringify({ success: false, error: friendly }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
