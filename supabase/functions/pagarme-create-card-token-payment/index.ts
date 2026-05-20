import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { sendWhatsAppInternal, buildCardRefusedMessage } from "../_shared/whatsapp-internal.ts";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;
const PAGARME_MASTER_RECIPIENT_ID = Deno.env.get("PAGARME_MASTER_RECIPIENT_ID") || "";

type Payload = {
  order_id: string;
  // Aceita tanto o token v5 (id retornado por POST /v5/tokens, prefixo "token_")
  // quanto o card_id v5 (prefixo "card_") — qualquer um dos dois é enviado para
  // /v5/orders no campo apropriado.
  card_token?: string;
  card_id?: string;
  installments: number;
  holder_name?: string;
  holder_document?: string;
  // Enriquecem o payload do antifraude da Pagar.me e reduzem recusas:
  customer_email?: string;
  customer_birthdate?: string; // YYYY-MM-DD
  session_id?: string; // device fingerprint vindo do frontend
};

function onlyDigits(value?: string | null) {
  return (value || "").replace(/\D/g, "");
}

function splitPhone(phone?: string | null) {
  const digits = onlyDigits(phone);
  if (digits.length < 10) return null;
  const local = digits.slice(-11);
  return {
    country_code: "55",
    area_code: local.slice(0, 2),
    number: local.slice(2),
  };
}

/**
 * Estrutura interna usada para montar billing/shipping do pedido de cartão.
 * Inclui campos legados (street/number/neighborhood) para compatibilidade
 * com versões anteriores da API e o `line_1` no formato exigido pela v5.
 */
type FullAddress = {
  street: string;
  number: string;
  neighborhood: string;
  complement: string;
  zip_code: string;
  city: string;
  state: string;
  country: "BR";
  line_1: string;
  line_2: string;
};

const UF_REGEX = /^[A-Z]{2}$/;
const CEP_REGEX = /^\d{8}$/;

/**
 * Normaliza um campo de endereço removendo:
 *  - caracteres de controle (\u0000-\u001F)
 *  - espaços duplicados
 *  - espaços/quebras de linha nas pontas
 * E aplica o limite máximo de caracteres aceito pela Pagar.me.
 */
function normalizeAddressField(value?: string | null, maxLen = 64): string {
  return String(value || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Valida e normaliza CEP brasileiro. Retorna 8 dígitos ou string vazia.
 */
function normalizeCep(value?: string | null): string {
  const digits = onlyDigits(value);
  return CEP_REGEX.test(digits) ? digits : "";
}

/**
 * Heurística para identificar valores claramente inválidos
 * (somente dígitos, somente pontuação ou tamanho insignificante).
 */
function looksLikeRealText(value: string, minLen = 2): boolean {
  if (value.length < minLen) return false;
  // precisa ter pelo menos uma letra (acentos incluídos)
  return /[a-zA-ZÀ-ÿ]/.test(value);
}

function normalizeState(value?: string | null): string {
  return String(value || "")
    .replace(/[^a-zA-Z]/g, "")
    .trim()
    .toUpperCase()
    .slice(0, 2);
}

function buildLine1(number: string, street: string, neighborhood: string): string {
  // A Pagar.me documenta o formato: "Número, Rua, Bairro" (separados por vírgula).
  // Veja: https://docs.pagar.me/reference/endereços
  const parts = [number, street, neighborhood].map((p) => String(p || "").trim()).filter(Boolean);
  return parts.join(", ").slice(0, 256);
}

/**
 * Monta o endereço de cobrança a partir dos dados do pedido.
 * Para delivery, exige rua/número/bairro/cidade/UF/CEP — caso falte algo, retorna
 * um erro estruturado para que a edge function aborte ANTES de chamar o gateway,
 * evitando o erro genérico `validation_error | billing | "street" is required`.
 * Para pickup/dine_in, tenta montar a partir do endereço do restaurante; se não
 * houver dados estruturados, usa um fallback explícito e loga o motivo.
 */
function buildBillingFromOrder(order: any, restaurant: any): {
  address: FullAddress;
  source: "delivery" | "restaurant" | "fallback";
  warning?: string;
} {
  // Normaliza todos os campos antes de validar/usar.
  const cepDigits = normalizeCep(order?.delivery_cep);
  const street = normalizeAddressField(order?.delivery_street, 200);
  const number = normalizeAddressField(order?.delivery_number, 16);
  const neighborhood = normalizeAddressField(order?.delivery_neighborhood, 64);
  const complement = normalizeAddressField(order?.delivery_complement, 64);
  const city = normalizeAddressField(order?.delivery_city, 64);
  const state = normalizeState(order?.delivery_state);
  const fullAddress = normalizeAddressField(order?.delivery_address, 256);

  if (order?.order_type === "delivery") {
    // Validação rigorosa server-side ANTES de chamar a Pagar.me.
    // Se algum campo crítico faltar, abortamos com BILLING_INCOMPLETE para que
    // o frontend exiba mensagem orientada ao usuário.
    const missing: { field: string; label: string }[] = [];
    if (!CEP_REGEX.test(cepDigits)) missing.push({ field: "delivery_cep", label: "CEP (8 dígitos)" });
    if (!looksLikeRealText(street)) missing.push({ field: "delivery_street", label: "rua" });
    if (!number) missing.push({ field: "delivery_number", label: "número" });
    if (!looksLikeRealText(neighborhood)) missing.push({ field: "delivery_neighborhood", label: "bairro" });
    if (!looksLikeRealText(city)) missing.push({ field: "delivery_city", label: "cidade" });
    if (!UF_REGEX.test(state)) missing.push({ field: "delivery_state", label: "estado (UF)" });
    if (!fullAddress) missing.push({ field: "delivery_address", label: "endereço completo" });

    if (missing.length > 0) {
      const labels = missing.map((m) => m.label).join(", ");
      const err = new Error(
        `Endereço de cobrança incompleto: ${labels}. Volte ao checkout, revise o endereço de entrega e tente novamente.`,
      ) as Error & { code?: string; missing_fields?: string[] };
      err.code = "BILLING_INCOMPLETE";
      err.missing_fields = missing.map((m) => m.field);
      throw err;
    }

    return {
      address: {
        street,
        number,
        neighborhood,
        complement,
        zip_code: cepDigits,
        city,
        state,
        country: "BR",
        line_1: buildLine1(number, street, neighborhood),
        line_2: complement,
      },
      source: "delivery",
    };
  }

  // pickup/dine_in: tenta usar dados estruturados do restaurante (não disponíveis
  // hoje no schema). Como `restaurants.address` é texto livre, caímos no fallback
  // controlado e logamos para investigação futura.
  const restaurantAddress = String(restaurant?.address || "").trim();
  if (restaurantAddress) {
    return {
      address: {
        street: restaurantAddress.slice(0, 200),
        number: "S/N",
        neighborhood: "Centro",
        complement: "",
        zip_code: "01310100",
        city: "São Paulo",
        state: "SP",
        country: "BR",
        line_1: buildLine1("S/N", restaurantAddress.slice(0, 200), "Centro"),
        line_2: "",
      },
      source: "restaurant",
      warning:
        "Endereço estruturado do restaurante não disponível; usando endereço do estabelecimento em texto livre + UF/CEP fallback.",
    };
  }

  return {
    address: {
      street: "Endereço do estabelecimento",
      number: "S/N",
      neighborhood: "Centro",
      complement: "",
      zip_code: "01310100",
      city: "São Paulo",
      state: "SP",
      country: "BR",
      line_1: buildLine1("S/N", "Endereço do estabelecimento", "Centro"),
      line_2: "",
    },
    source: "fallback",
    warning: "Pedido sem endereço estruturado e restaurante sem endereço cadastrado.",
  };
}

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

async function pagarmeFetch(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.pagar.me/core/v5${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      authorization: authHeader(),
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  if (!response.ok) {
    // Log completo do erro da Pagar.me para diagnóstico.
    console.error("[pagarme] API error", {
      path,
      status: response.status,
      body: json,
    });
    const error = new Error(json?.message || json?.errors?.[0]?.message || `Pagar.me ${response.status}`) as Error & { provider?: any; status?: number };
    error.provider = json;
    error.status = response.status;
    throw error;
  }

  return json;
}

async function validateRecipientAccess(recipientId: string): Promise<void> {
  const res = await fetch(`https://api.pagar.me/core/v5/recipients/${recipientId}`, {
    headers: { accept: "application/json", authorization: authHeader() },
  });
  if (res.ok) return;
  const text = await res.text().catch(() => "");
  let detail = "";
  try {
    const json = text ? JSON.parse(text) : null;
    detail = json?.message || json?.errors?.[0]?.message || `HTTP ${res.status}`;
  } catch {
    detail = `HTTP ${res.status}`;
  }
  if (res.status === 401 || res.status === 403 || /authorization/i.test(detail)) {
    throw new Error(
      `A chave da Pagar.me configurada não tem acesso ao recipient ${recipientId}. ` +
        `Verifique se a PAGARME_SECRET_KEY pertence à mesma conta master e ao mesmo ambiente (test/live) do recipient. Detalhe: ${detail}`,
    );
  }
  if (res.status === 404) {
    throw new Error(
      `Recipient ${recipientId} não foi encontrado na conta atual da Pagar.me. Confirme o ID e a conta master associada à chave.`,
    );
  }
  throw new Error(`Falha ao validar recipient na Pagar.me: ${detail}`);
}

function translateStatusDetail(detail?: string | null, message?: string | null) {
  const normalized = String(detail || "").toLowerCase();
  const map: Record<string, string> = {
    declined: "Pagamento recusado pela operadora.",
    refused: "Pagamento recusado pela operadora.",
    failed: "Não foi possível autorizar o cartão.",
    antifraud_reproved: "Pagamento recusado por análise de segurança.",
    gateway_timeout: "Tempo de resposta excedido. Tente novamente.",
    invalid_card: "Dados do cartão inválidos.",
    invalid_cvv: "Código de segurança inválido.",
    invalid_expiration_date: "Data de validade inválida.",
    insufficient_funds: "Saldo ou limite insuficiente.",
    stolen_card: "Cartão bloqueado pela operadora.",
    lost_card: "Cartão bloqueado pela operadora.",
    restricted_card: "Cartão não autorizado para esta compra.",
  };

  if (normalized && map[normalized]) return map[normalized];
  if (message) return message;
  return "Pagamento não autorizado.";
}

function mapStatus(status?: string | null) {
  const normalized = String(status || "").toLowerCase();
  if (["paid", "captured", "authorized"].includes(normalized)) {
    return { payment_status: "paid", order_status: "confirmed" };
  }
  if (["failed", "declined", "refused", "canceled", "cancelled"].includes(normalized)) {
    return { payment_status: "failed", order_status: "cancelled" };
  }
  if (["processing", "pending", "waiting_payment"].includes(normalized)) {
    return { payment_status: "awaiting_payment" };
  }
  return { payment_status: "awaiting_payment" };
}

/**
 * Avalia se o restaurante pode receber pagamentos online via split.
 * Sinal canônico: status do recipient na Pagar.me (não onboarding_status).
 * `registration`/`affiliation` PODEM transacionar, só não podem sacar.
 */
function evaluateRecipientEligibility(settings: any, recipient: any): {
  canTransact: boolean;
  blockReason?: string;
} {
  if (!recipient?.external_recipient_id) {
    return { canTransact: false, blockReason: "missing_recipient" };
  }
  if (!PAGARME_MASTER_RECIPIENT_ID) {
    return { canTransact: false, blockReason: "missing_master_recipient" };
  }
  if (settings?.payment_online_enabled === false) {
    return { canTransact: false, blockReason: "online_disabled" };
  }
  const meta = (recipient?.recipient_metadata as Record<string, unknown> | null) || {};
  const metaCanTransact = meta?.can_transact;
  const status = String(recipient?.recipient_status || "").toLowerCase();
  const statusAllowsTransact = ["active", "registration", "affiliation"].includes(status);
  const canTransact =
    typeof metaCanTransact === "boolean" ? metaCanTransact : statusAllowsTransact;
  if (!canTransact) {
    return { canTransact: false, blockReason: `recipient_status_${status || "unknown"}` };
  }
  return { canTransact: true };
}

function buildSplit(amountCents: number, settings: any, recipient: any) {
  const merchantRecipientId = recipient?.external_recipient_id || null;
  const eligibility = evaluateRecipientEligibility(settings, recipient);
  if (!eligibility.canTransact) {
    return { splits: [] as Array<Record<string, unknown>>, snapshot: { applied: false } as Record<string, unknown>, platformFeeAmount: 0, merchantAmount: amountCents, merchantRecipientId };
  }
  const pct = Number(settings?.platform_fee_percentage || 0);
  const fixed = Number(settings?.platform_fee_fixed_amount || 0);
  if (pct < 0 || pct > 50) {
    throw new Error(`Configuração inválida: platform_fee_percentage = ${pct}% fora do intervalo permitido (0–50%).`);
  }
  const platformFeeAmount = Math.max(0, Math.round((amountCents * pct) / 100 + fixed * 100));
  const merchantAmount = Math.max(0, amountCents - platformFeeAmount);
  if (platformFeeAmount === 0 || merchantAmount === 0) {
    return { splits: [], snapshot: { applied: false, reason: "fee_zero" }, platformFeeAmount: 0, merchantAmount: amountCents, merchantRecipientId };
  }
  const splits = [
    {
      amount: merchantAmount,
      recipient_id: merchantRecipientId,
      type: "flat",
      options: { charge_processing_fee: true, charge_remainder_fee: true, liable: true },
    },
    {
      amount: platformFeeAmount,
      recipient_id: PAGARME_MASTER_RECIPIENT_ID,
      type: "flat",
      // liable: true segue a recomendação oficial Pagar.me — em chargeback,
      // a perda é proporcional ao split (Menutize devolve sua taxa de 1,5%).
      options: { charge_processing_fee: false, charge_remainder_fee: false, liable: true },
    },
  ];
  return {
    splits,
    snapshot: {
      applied: true,
      master_recipient_id: PAGARME_MASTER_RECIPIENT_ID,
      merchant_recipient_id: merchantRecipientId,
      platform_fee_percentage: pct,
      platform_fee_fixed_amount: fixed,
      platform_fee_amount_cents: platformFeeAmount,
      merchant_amount_cents: merchantAmount,
      total_amount_cents: amountCents,
    },
    platformFeeAmount,
    merchantAmount,
    merchantRecipientId,
  };
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  let orderRef: any = null;
  let bodyRef: Payload | null = null;

  try {
    const body = await req.json() as Payload;
    bodyRef = body;

    if (!body.order_id) throw new Error("order_id obrigatório");
    if (!body.card_token && !body.card_id) throw new Error("card_token ou card_id obrigatório");
    if (!body.installments || body.installments < 1) throw new Error("installments inválido");

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("*")
      .eq("id", body.order_id)
      .maybeSingle();

    if (orderError || !order) throw new Error("Pedido não encontrado");
    orderRef = order;

    const amount = Math.round(Number(order.total_amount || 0) * 100);
    if (!amount || amount < 100) {
      throw new Error("Valor mínimo para pagamento por cartão é R$ 1,00.");
    }

    const document = onlyDigits(body.holder_document || order.customer_cpf);
    const phone = splitPhone(order.customer_phone);

    const [{ data: settings }, { data: recipient }, { data: restaurant }] = await Promise.all([
      supabase.from("restaurant_payment_settings").select("*").eq("restaurant_id", order.restaurant_id).maybeSingle(),
      supabase.from("restaurant_payment_recipients").select("*").eq("restaurant_id", order.restaurant_id).maybeSingle(),
      supabase.from("restaurants").select("id, name, address, slug, public_base_url").eq("id", order.restaurant_id).maybeSingle(),
    ]);

    // Bloqueia cobrança online se o restaurante ainda não pode receber via split.
    // Usa o status real do recipient (segue regra Pagar.me).
    const eligibility = evaluateRecipientEligibility(settings, recipient);
    if (!eligibility.canTransact) {
      const messageMap: Record<string, string> = {
        missing_recipient: "Pagamento com cartão indisponível: a conta de recebimento ainda não foi cadastrada na Pagar.me.",
        missing_master_recipient: "Pagamento com cartão indisponível: configuração da plataforma incompleta. Contate o suporte.",
        online_disabled: "Pagamento com cartão está desativado para este restaurante.",
      };
      const reason = eligibility.blockReason || "unknown";
      const friendly =
        messageMap[reason] ||
        "Pagamento com cartão indisponível: a conta de recebimento foi bloqueada/recusada pela Pagar.me. Tente outro método.";
      throw new Error(friendly);
    }

    const splitCtx = buildSplit(amount, settings, recipient);

    // Valida acesso ao recipient antes de criar a cobrança para falhar com erro claro
    // em caso de mismatch de ambiente/conta da PAGARME_SECRET_KEY.
    if (splitCtx.splits.length > 0 && splitCtx.merchantRecipientId) {
      await validateRecipientAccess(splitCtx.merchantRecipientId);
      if (PAGARME_MASTER_RECIPIENT_ID) {
        await validateRecipientAccess(PAGARME_MASTER_RECIPIENT_ID);
      }
    }

    const { address: billing, source: billingSource, warning: billingWarning } = buildBillingFromOrder(order, restaurant);

    // Endereço no formato v5 (line_1, zip_code, city, state, country) — exigido
    // dentro de `card.billing_address` quando usamos card_token/card_id.
    const billingAddressV5 = {
      line_1: billing.line_1,
      line_2: billing.line_2,
      zip_code: billing.zip_code,
      city: billing.city,
      state: billing.state,
      country: billing.country,
    };

    // IP real do cliente para sinais de antifraude.
    const xff = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "";
    const clientIp = xff.split(",")[0]?.trim() || undefined;

    // E-mail real do cliente (vindo do form ou persistido no pedido) tem peso
    // grande no score do antifraude. Se não houver, usamos o sintético como
    // último recurso — mas deixamos log para auditoria.
    const realEmail = String(body.customer_email || (order as any).customer_email || "").trim().toLowerCase();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(realEmail);
    const customerEmail = isValidEmail
      ? realEmail
      : `${onlyDigits(order.customer_phone) || order.id}@cliente.marketize.app`;
    if (!isValidEmail) {
      console.warn("[pagarme-create-card-token-payment] e-mail sintético em uso (sem e-mail real do cliente)", {
        order_id: order.id,
      });
    }

    // Birthdate opcional — formato esperado YYYY-MM-DD.
    const birthdateRaw = String(body.customer_birthdate || (order as any).customer_birthdate || "").trim();
    const customerBirthdate = /^\d{4}-\d{2}-\d{2}$/.test(birthdateRaw) ? birthdateRaw : undefined;

    // session_id (device fingerprint) — quando o frontend envia, melhora score.
    const sessionId = String(body.session_id || "").trim().slice(0, 128) || undefined;

    const payload = {
      code: order.id,
      items: Array.isArray(order.items) && order.items.length > 0
        ? order.items.map((item: any, index: number) => ({
            amount: Math.round(Number(item.price ?? 0) * 100),
            description: String(item.name || `Item ${index + 1}`).slice(0, 255),
            quantity: Number(item.quantity || 1),
            code: String(item.product_id || item.id || `item_${index + 1}`),
          }))
        : [{
            amount,
            description: `Pedido #${order.order_number}`,
            quantity: 1,
            code: order.id,
          }],
      customer: {
        name: body.holder_name || order.customer_name || "Cliente",
        email: customerEmail,
        type: "individual",
        document: document || undefined,
        document_type: document?.length === 14 ? "CNPJ" : "CPF",
        phones: phone ? { mobile_phone: phone } : undefined,
        ...(customerBirthdate ? { birthdate: customerBirthdate } : {}),
        // Endereço do comprador no nível de customer — algumas validações de
        // antifraude/billing só ficam satisfeitas quando o customer também
        // possui address completo.
        address: {
          line_1: billing.line_1,
          line_2: billing.line_2,
          zip_code: billing.zip_code,
          city: billing.city,
          state: billing.state,
          country: billing.country,
        },
      },
      payments: [
        {
          payment_method: "credit_card",
          credit_card: {
            installments: Number(body.installments),
            statement_descriptor: "MARKETIZE",
            operation_type: "auth_and_capture",
            // Pagar.me v5 exige billing_address dentro de `card` quando usamos
            // card_token/card_id (não aceita no nível de credit_card). Veja:
            // https://docs.pagar.me/reference/criar-pedido
            card: {
              billing_address: billingAddressV5,
            },
            ...(body.card_id ? { card_id: body.card_id } : { card_token: body.card_token }),
          },
          ...(splitCtx.splits.length > 0 ? { split: splitCtx.splits } : {}),
        },
      ],
      // Shipping ajuda a alimentar o motor de antifraude. Só faz sentido em
      // pedidos de delivery, onde temos um destinatário real.
      ...(billingSource === "delivery"
        ? {
            shipping: {
              amount: Math.round(Number(order.delivery_fee || 0) * 100),
              description: `Entrega pedido #${order.order_number}`,
              recipient_name: String(order.customer_name || "Cliente").slice(0, 64),
              recipient_phone: onlyDigits(order.customer_phone) || undefined,
              address: {
                line_1: billing.line_1,
                line_2: billing.line_2,
                zip_code: billing.zip_code,
                city: billing.city,
                state: billing.state,
                country: billing.country,
              },
            },
          }
        : {}),
      ...(clientIp ? { ip: clientIp } : {}),
      ...(sessionId ? { session_id: sessionId } : {}),
      metadata: {
        order_id: order.id,
        restaurant_id: order.restaurant_id,
        checkout_type: "card",
        billing_source: billingSource,
        ...(sessionId ? { session_id: sessionId } : {}),
        ...(isValidEmail ? { real_email_used: true } : { real_email_used: false }),
      },
    };

    console.log("[pagarme-create-card-token-payment] payload summary", {
      order_id: order.id,
      amount_cents: amount,
      installments: Number(body.installments),
      order_type: order.order_type,
      billing_source: billingSource,
      billing_warning: billingWarning,
      billing_line_1: billing.line_1,
      billing_zip: billing.zip_code,
      billing_city: billing.city,
      billing_state: billing.state,
      has_ip: !!clientIp,
      has_session_id: !!sessionId,
      has_real_email: isValidEmail,
      has_birthdate: !!customerBirthdate,
      has_split: splitCtx.splits.length > 0,
    });
    if (billingWarning) {
      console.warn("[pagarme-create-card-token-payment] billing warning", billingWarning);
    }

    const pagarmeOrder = await pagarmeFetch("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    const charge = pagarmeOrder?.charges?.[0] || null;
    const transaction = charge?.last_transaction || null;
    const providerStatus = transaction?.status || charge?.status || pagarmeOrder?.status || "pending";
    const mapped = mapStatus(providerStatus);
    const providerDetail = transaction?.acquirer_message || transaction?.gateway_response?.errors?.[0]?.message || transaction?.status || charge?.status || null;
    let providerDetailPt = translateStatusDetail(providerStatus, providerDetail);

    // ─────────────────────────────────────────────────────────────────────
    // Detecção de recusa por ANTIFRAUDE da Pagar.me.
    // Sintomas: o emissor do cartão APROVA (acquirer_return_code = "0000",
    // acquirer_message contém "aprovad"), mas a transação é marcada como
    // failed/not_authorized porque o motor antifraude reprovou.
    // Também consideramos `antifraud_response.status === "reproved"`.
    // ─────────────────────────────────────────────────────────────────────
    const antifraudResp = transaction?.antifraud_response || charge?.antifraud_response || null;
    const antifraudScore = antifraudResp?.score ?? null;
    const antifraudStatusRaw = String(antifraudResp?.status || antifraudResp?.return_code || "").toLowerCase();
    const acquirerReturnCode = String(transaction?.acquirer_return_code || "").trim();
    const acquirerMessageLower = String(transaction?.acquirer_message || "").toLowerCase();
    const txStatusLower = String(transaction?.status || "").toLowerCase();
    const isAntifraudReproved =
      antifraudStatusRaw === "reproved" ||
      (acquirerReturnCode === "0000" &&
        /aprovad/.test(acquirerMessageLower) &&
        ["failed", "not_authorized", "refused", "declined"].includes(txStatusLower));

    if (isAntifraudReproved) {
      providerDetailPt =
        "Sua transação foi cancelada por análise de segurança da operadora. " +
        "Tente outro cartão ou pague via PIX.";
      console.warn("[pagarme-create-card-token-payment] ANTIFRAUD_REPROVED", {
        order_id: order.id,
        antifraud_score: antifraudScore,
        antifraud_status: antifraudStatusRaw,
        acquirer_return_code: acquirerReturnCode,
        acquirer_message: transaction?.acquirer_message,
        tx_status: txStatusLower,
      });
    }

    await supabase.from("card_payment_attempts").insert({
      restaurant_id: order.restaurant_id,
      order_id: order.id,
      mp_payment_id: null,
      status: providerStatus,
      status_detail: providerDetail,
      status_detail_pt: providerDetailPt,
      amount: Number(order.total_amount || 0),
      installments: Number(body.installments),
      payment_method_id: "credit_card",
      last_four: transaction?.card?.last_four_digits || transaction?.card?.last_four || null,
      error_message: mapped.payment_status === "failed" ? providerDetailPt : null,
    });

    const update: Record<string, unknown> = {
      payment_status: mapped.payment_status,
      payment_method: "credit_card",
      payment_gateway_provider: "pagarme",
      payment_external_checkout_id: pagarmeOrder?.id || order.payment_external_checkout_id,
      payment_external_charge_id: charge?.id || order.payment_external_charge_id,
      payment_details: {
        ...((order.payment_details as Record<string, unknown> | null) ?? {}),
        provider_label: "Pagar.me",
        checkout_mode: "white_label",
        checkout_type: "card",
        provider_status: providerStatus,
        provider_status_detail: providerDetail,
        provider_status_detail_pt: providerDetailPt,
        installments: Number(body.installments),
        last_four: transaction?.card?.last_four_digits || transaction?.card?.last_four || null,
        split: splitCtx.snapshot,
        antifraud_reproved: isAntifraudReproved,
        antifraud_score: antifraudScore,
        antifraud_status: antifraudStatusRaw || null,
        acquirer_return_code: acquirerReturnCode || null,
        acquirer_message: transaction?.acquirer_message || null,
      },
      payment_split_snapshot: splitCtx.snapshot,
    };

    if (mapped.order_status) update.status = mapped.order_status;
    if (mapped.payment_status === "paid") update.paid_at = new Date().toISOString();
    if (mapped.payment_status === "failed") update.payment_failed_at = new Date().toISOString();

    const { error: updateError } = await supabase.from("orders").update(update).eq("id", order.id);
    if (updateError) throw new Error(updateError.message);

    // Upsert payment_transactions
    const totalGross = Number(order.total_amount || 0);
    const platformFeeReais = splitCtx.platformFeeAmount / 100;
    const merchantNetReais = splitCtx.merchantAmount / 100;
    // Extrai a taxa real cobrada pela Pagar.me (acquirer fee + antifraude).
    // Esse valor é debitado do recebedor (porque marcamos liable=true), então o
    // líquido real do lojista é gross - platform_fee - gateway_fee.
    const gatewayFeeCents = Number(transaction?.fee ?? charge?.fee ?? 0) || 0;
    const gatewayFeeReais = gatewayFeeCents / 100;
    const acquirerName = transaction?.acquirer_name || transaction?.acquirer || null;
    const feeBreakdown = {
      gateway_fee_cents: gatewayFeeCents,
      acquirer_name: acquirerName,
      acquirer_return_code: acquirerReturnCode || null,
      antifraud_fee_cents: Number((transaction?.antifraud_fee as number) || 0) || 0,
      raw_charge_fee: charge?.fee ?? null,
      raw_transaction_fee: transaction?.fee ?? null,
    };
    const txStatus: "pending" | "paid" | "failed" =
      mapped.payment_status === "paid" ? "paid" : mapped.payment_status === "failed" ? "failed" : "pending";

    const { data: existingTx } = await supabase
      .from("payment_transactions")
      .select("id")
      .eq("order_id", order.id)
      .eq("provider", "pagarme")
      .maybeSingle();

    const txPayload: Record<string, unknown> = {
      restaurant_id: order.restaurant_id,
      order_id: order.id,
      provider: "pagarme",
      payment_method: "credit_card",
      transaction_status: txStatus,
      amount_gross: totalGross,
      // Líquido = bruto - taxa plataforma - taxa gateway (que é debitada do lojista
      // porque o split foi configurado com liable=true no recebedor).
      amount_net: splitCtx.splits.length > 0
        ? Math.max(0, merchantNetReais - gatewayFeeReais)
        : Math.max(0, totalGross - gatewayFeeReais),
      platform_fee_amount: splitCtx.splits.length > 0 ? platformFeeReais : 0,
      gateway_fee_amount: gatewayFeeReais,
      provider_fee_breakdown: feeBreakdown,
      external_checkout_id: pagarmeOrder?.id || null,
      external_charge_id: charge?.id || null,
      split_snapshot: splitCtx.snapshot,
      transaction_metadata: {
        provider_status: providerStatus,
        provider_status_detail: providerDetail,
        provider_status_detail_pt: providerDetailPt,
        installments: Number(body.installments),
        last_four: transaction?.card?.last_four_digits || transaction?.card?.last_four || null,
        antifraud_reproved: isAntifraudReproved,
        antifraud_score: antifraudScore,
        antifraud_status: antifraudStatusRaw || null,
        acquirer_return_code: acquirerReturnCode || null,
        acquirer_message: transaction?.acquirer_message || null,
        session_id_used: !!sessionId,
        real_email_used: isValidEmail,
        birthdate_sent: !!customerBirthdate,
      },
      ...(txStatus === "paid" ? { paid_at: new Date().toISOString(), captured_at: new Date().toISOString() } : {}),
      ...(txStatus === "failed" ? { failed_at: new Date().toISOString() } : {}),
    };

    if (existingTx) {
      await supabase.from("payment_transactions").update(txPayload).eq("id", existingTx.id);
    } else {
      await supabase.from("payment_transactions").insert(txPayload);
    }

    // ──────────────────────────────────────────────────────────────────────
    // WhatsApp: notifica o cliente quando o cartão é recusado (antifraude
    // ou banco). Não envia em sucesso — o fluxo do front já leva pra tela
    // de pedido, que cobre a confirmação visualmente. Falha silenciosa.
    // ──────────────────────────────────────────────────────────────────────
    if (mapped.payment_status === "failed" && order.customer_phone) {
      try {
        const reason: "antifraud" | "bank" | "generic" = isAntifraudReproved
          ? "antifraud"
          : (acquirerReturnCode && acquirerReturnCode !== "0000")
            ? "bank"
            : "generic";

        const baseUrl = (restaurant?.public_base_url || "https://tasty-tables-now.lovable.app")
          .toString()
          .trim()
          .replace(/\/+$/, "") || "https://tasty-tables-now.lovable.app";
        const retryLink = restaurant?.slug
          ? `${baseUrl}/menu/${restaurant.slug}/pedido/${order.id}`
          : null;

        const message = buildCardRefusedMessage({
          customerName: order.customer_name,
          orderNumber: order.order_number,
          totalAmount: Number(order.total_amount || 0),
          reason,
          providerDetailPt,
          retryLink,
          restaurantName: restaurant?.name || null,
        });

        const result = await sendWhatsAppInternal({
          restaurant_id: order.restaurant_id,
          to_phone: order.customer_phone,
          customer_name: order.customer_name,
          message,
          message_type: "card_refused",
          order_id: order.id,
          // Idempotência por tentativa de cobrança: cada nova tentativa de
          // cartão (charge_id diferente) pode notificar de novo, mas retries
          // do mesmo charge não duplicam a mensagem.
          idempotency_key: `card_refused:${order.id}:${charge?.id ?? order.payment_external_charge_id ?? "no_charge"}`,
        });
        console.info("[pagarme-create-card-token-payment] WhatsApp recusa enviada", {
          order_id: order.id,
          reason,
          ok: result.ok,
          send_reason: result.reason,
        });
      } catch (e) {
        console.warn("[pagarme-create-card-token-payment] falha ao notificar recusa", e);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      provider_status: providerStatus,
      provider_status_detail: providerDetail,
      provider_status_detail_pt: providerDetailPt,
      payment_status: mapped.payment_status,
      code: isAntifraudReproved ? "ANTIFRAUD_REPROVED" : undefined,
      antifraud_reproved: isAntifraudReproved,
      antifraud_score: antifraudScore,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error: any) {
    console.error("[pagarme-create-card-token-payment]", {
      message: error?.message,
      code: error?.code,
      provider: error?.provider,
      status: error?.status,
    });

    // Erros estruturados de validação do gateway (ex: billing.street is required)
    // são traduzidos em uma mensagem orientada ao usuário.
    const providerErrors = Array.isArray(error?.provider?.errors)
      ? error.provider.errors
      : [];
    const providerErrorBag = error?.provider?.errors && typeof error.provider.errors === "object"
      ? error.provider.errors
      : null;
    const billingFromArray = providerErrors.find((e: any) =>
      String(e?.parameter_name || e?.code || "").toLowerCase().includes("billing"),
    );
    const billingFromBag = providerErrorBag
      ? Object.entries(providerErrorBag).find(([key]) => key.toLowerCase().includes("billing"))
      : null;
    const isBillingValidation =
      error?.code === "BILLING_INCOMPLETE" ||
      !!billingFromArray ||
      !!billingFromBag ||
      /billing/i.test(String(error?.message || ""));

    const friendlyMessage = isBillingValidation
      ? "Endereço de cobrança incompleto. Volte ao checkout, revise CEP, rua, número, bairro, cidade e estado, e tente novamente."
      : error?.message || "Não foi possível processar o pagamento.";

    if (orderRef && bodyRef) {
      try {
        await supabase.from("card_payment_attempts").insert({
          restaurant_id: orderRef.restaurant_id,
          order_id: orderRef.id,
          mp_payment_id: null,
          status: isBillingValidation ? "validation_error" : "error",
          status_detail: error?.provider?.errors?.[0]?.code || null,
          status_detail_pt: isBillingValidation
            ? friendlyMessage
            : translateStatusDetail(error?.provider?.errors?.[0]?.code, error?.message),
          amount: Number(orderRef.total_amount || 0),
          installments: Number(bodyRef.installments || 1),
          payment_method_id: "credit_card",
          last_four: null,
          error_message: error?.message || "Erro desconhecido",
        });
      } catch (logError) {
        console.error("[pagarme-create-card-token-payment] failed to log", logError);
      }
    }

    return new Response(JSON.stringify({
      success: false,
      error: friendlyMessage,
      code: isBillingValidation ? "BILLING_INCOMPLETE" : (error?.code || undefined),
      missing_fields: error?.missing_fields || undefined,
      provider_errors: error?.provider?.errors || undefined,
    }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});