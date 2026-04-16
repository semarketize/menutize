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

interface CreatePayload {
  order_id: string;
  customer_name: string;
  customer_phone?: string;
  customer_cpf?: string;
  expires_in_minutes?: number;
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

// Validação de CPF (algoritmo dos dígitos verificadores)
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

// Traduz erros conhecidos do Asaas para mensagens amigáveis
function friendlyAsaasError(msg: string): string {
  const m = (msg || "").toLowerCase();
  // Valor mínimo (várias variações que o Asaas pode retornar)
  if (
    m.includes("valor mínimo") ||
    m.includes("minimum value") ||
    m.includes("não pode ser menor que r$ 5") ||
    m.includes("menor que r$ 5") ||
    (m.includes("r$ 5,00") && (m.includes("menor") || m.includes("minimo") || m.includes("mínimo")))
  ) {
    return "Pedido mínimo para PIX é R$ 5,00. Adicione mais itens ou escolha outro método de pagamento.";
  }
  if (m.includes("cpf") || m.includes("cnpj")) return "CPF/CNPJ inválido. Verifique e tente novamente.";
  if (m.includes("e-mail") || m.includes("email")) return "E-mail inválido.";
  if (m.includes("telefone") || m.includes("phone")) return "Telefone inválido.";
  return msg;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!ASAAS_API_KEY) throw new Error("ASAAS_API_KEY não configurada");

    const body = await req.json() as CreatePayload;
    if (!body.order_id) throw new Error("order_id obrigatório");
    if (!body.customer_name) throw new Error("customer_name obrigatório");

    // Validação obrigatória de CPF/CNPJ
    const cpfCnpj = onlyDigits(body.customer_cpf);
    if (!cpfCnpj) {
      return new Response(JSON.stringify({
        success: false,
        error: "CPF é obrigatório para gerar cobrança PIX.",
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

    // Buscar o pedido
    const { data: order, error: orderErr } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.order_id)
      .maybeSingle();

    if (orderErr || !order) throw new Error("Pedido não encontrado");

    // Validação preventiva: PIX exige valor mínimo de R$ 5,00
    const orderTotal = Number(order.total_amount);
    if (!orderTotal || orderTotal < 5) {
      // Marca pedido como falha para não poluir o painel
      await supabase
        .from("orders")
        .update({ payment_status: "failed", status: "cancelled" })
        .eq("id", order.id);
      return new Response(JSON.stringify({
        success: false,
        error: "Pedido mínimo para PIX é R$ 5,00. Adicione mais itens ou escolha outro método de pagamento.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Idempotência: se já existe cobrança válida, retornar a mesma
    if (order.asaas_payment_id && order.payment_qr_code && order.payment_status === "awaiting_payment") {
      return new Response(JSON.stringify({
        success: true,
        order_id: order.id,
        asaas_payment_id: order.asaas_payment_id,
        qr_code: order.payment_qr_code,
        qr_code_image: order.payment_qr_code_image,
        expires_at: order.payment_expires_at,
        amount: orderTotal,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // 1) Criar/buscar cliente no Asaas
    let customerId = order.asaas_customer_id;
    if (!customerId) {
      const phone = onlyDigits(body.customer_phone);

      // Tenta buscar por CPF primeiro (mais confiável)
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

    // 2) Criar cobrança PIX
    const expiresInMin = Math.max(5, Math.min(60, body.expires_in_minutes || 30));
    const dueDate = new Date(Date.now() + expiresInMin * 60_000);
    const dueDateStr = dueDate.toISOString().split("T")[0]; // YYYY-MM-DD

    const paymentPayload = {
      customer: customerId,
      billingType: "PIX",
      value: Number(order.total_amount),
      dueDate: dueDateStr,
      description: `Pedido #${order.order_number}`,
      externalReference: order.id,
    };

    const payment = await asaasFetch("/payments", {
      method: "POST",
      body: JSON.stringify(paymentPayload),
    });

    // 3) Buscar QR Code do PIX
    const qr = await asaasFetch(`/payments/${payment.id}/pixQrCode`);
    // qr: { encodedImage (base64), payload (copia-cola), expirationDate }

    const expiresAt = qr.expirationDate
      ? new Date(qr.expirationDate).toISOString()
      : new Date(Date.now() + expiresInMin * 60_000).toISOString();

    // 4) Atualizar pedido
    const { error: updErr } = await supabase
      .from("orders")
      .update({
        asaas_payment_id: payment.id,
        asaas_customer_id: customerId,
        payment_status: "awaiting_payment",
        payment_method: "pix",
        payment_qr_code: qr.payload,
        payment_qr_code_image: qr.encodedImage,
        payment_expires_at: expiresAt,
      })
      .eq("id", order.id);

    if (updErr) throw new Error(`Erro ao salvar pagamento: ${updErr.message}`);

    return new Response(JSON.stringify({
      success: true,
      order_id: order.id,
      asaas_payment_id: payment.id,
      qr_code: qr.payload,
      qr_code_image: qr.encodedImage,
      expires_at: expiresAt,
      amount: Number(order.total_amount),
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    const friendly = friendlyAsaasError(err.message || "Erro desconhecido");
    console.error("[asaas-create-pix-payment] error:", err.message);
    return new Response(JSON.stringify({ success: false, error: friendly }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
