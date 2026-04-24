import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY") ?? "";
const PAGARME_ACCOUNT_ID = Deno.env.get("PAGARME_ACCOUNT_ID") ?? "";
const PAGARME_MASTER_RECIPIENT_ID = Deno.env.get("PAGARME_MASTER_RECIPIENT_ID") ?? "";

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

async function pagarmeFetch(path: string) {
  const res = await fetch(`https://api.pagar.me/core/v5${path}`, {
    headers: { accept: "application/json", authorization: authHeader() },
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, ok: res.ok, body: json };
}

function detectEnvironmentFromKey(key: string): "test" | "live" | "unknown" {
  if (!key) return "unknown";
  if (/^sk_test/i.test(key)) return "test";
  if (/^sk_live/i.test(key) || /^sk_[A-Za-z0-9]{20,}$/.test(key)) return "live";
  return "unknown";
}

function maskKey(key: string): string {
  if (!key) return "(vazio)";
  if (key.length <= 12) return `${key.slice(0, 4)}…`;
  return `${key.slice(0, 8)}…${key.slice(-4)}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHdr = req.headers.get("Authorization");
    if (!authHdr?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHdr } },
    });
    const token = authHdr.replace("Bearer ", "");
    const { data: userData, error: userErr } = await userClient.auth.getUser(token);
    if (userErr || !userData?.user?.id) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: isSuper } = await admin.rpc("has_role", {
      _user_id: userData.user.id,
      _role: "super_admin",
    });
    if (isSuper !== true) {
      return new Response(JSON.stringify({ error: "Forbidden: apenas super admins." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let recipientToTest: string | null = null;
    try {
      const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
      const candidate = (body?.recipient_id ?? "").toString().trim();
      if (candidate) recipientToTest = candidate;
    } catch { /* ignore */ }

    const environmentFromKey = detectEnvironmentFromKey(PAGARME_SECRET_KEY);
    const masked = maskKey(PAGARME_SECRET_KEY);

    if (!PAGARME_SECRET_KEY) {
      return new Response(
        JSON.stringify({
          ok: false,
          configured: false,
          message: "PAGARME_SECRET_KEY não configurada nos secrets.",
          environment_from_key: environmentFromKey,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Pagar.me v5 não tem GET /account, mas listar recipients confirma se a chave é válida
    // mas GET /merchants/me retorna explicitamente o merchant + default_account associado à chave.
    // Mantemos /recipients como fallback caso o endpoint /merchants/me não esteja disponível para a chave.
    const merchantMe = await pagarmeFetch("/merchants/me");
    const list = await pagarmeFetch("/recipients?size=1");

    let accountIdFromMerchant: string | null = null;
    let merchantId: string | null = null;
    let merchantName: string | null = null;
    let merchantDocument: string | null = null;
    let merchantStatus: string | null = null;
    if (merchantMe.ok && merchantMe.body) {
      const m = merchantMe.body;
      merchantId = m?.id ?? null;
      merchantName = m?.name ?? null;
      merchantDocument = m?.document ?? null;
      merchantStatus = m?.status ?? null;
      accountIdFromMerchant =
        m?.default_account?.id ??
        m?.account?.id ??
        m?.accounts?.[0]?.id ??
        null;
    }

    let accountIdFromList: string | null = null;
    let firstRecipientId: string | null = null;
    if (list.ok && Array.isArray(list.body?.data) && list.body.data[0]) {
      const first = list.body.data[0];
      firstRecipientId = first?.id ?? null;
      accountIdFromList = first?.metadata?.account_id ?? first?.gateway_recipients?.[0]?.account_id ?? null;
    }

    const detectedAccountId = accountIdFromMerchant || accountIdFromList;
    const accountIdMatchesConfigured = PAGARME_ACCOUNT_ID
      ? detectedAccountId === PAGARME_ACCOUNT_ID
      : null;

    // Tenta pegar o master recipient configurado, se houver
    let masterCheck: any = null;
    if (PAGARME_MASTER_RECIPIENT_ID) {
      const m = await pagarmeFetch(`/recipients/${PAGARME_MASTER_RECIPIENT_ID}`);
      masterCheck = {
        recipient_id: PAGARME_MASTER_RECIPIENT_ID,
        ok: m.ok,
        status: m.status,
        name: m.body?.name ?? m.body?.register_information?.company_name ?? null,
        document: m.body?.register_information?.document ?? null,
        recipient_status: m.body?.status ?? null,
        error: m.ok ? null : (m.body?.message || m.body?.errors?.[0]?.message || `HTTP ${m.status}`),
      };
    }

    let recipientCheck: any = null;
    if (recipientToTest) {
      const r = await pagarmeFetch(`/recipients/${recipientToTest}`);
      recipientCheck = {
        recipient_id: recipientToTest,
        ok: r.ok,
        status: r.status,
        name: r.body?.name ?? r.body?.register_information?.company_name ?? null,
        document: r.body?.register_information?.document ?? null,
        recipient_status: r.body?.status ?? null,
        error: r.ok ? null : (r.body?.message || r.body?.errors?.[0]?.message || `HTTP ${r.status}`),
      };
    }

    return new Response(
      JSON.stringify({
        ok: list.ok,
        configured: true,
        secret_key_masked: masked,
        environment_from_key: environmentFromKey,
        configured_account_id: PAGARME_ACCOUNT_ID || null,
        configured_master_recipient_id: PAGARME_MASTER_RECIPIENT_ID || null,
        detected_account_id: detectedAccountId,
        account_id_matches_configured: accountIdMatchesConfigured,
        merchant: merchantMe.ok
          ? {
              id: merchantId,
              name: merchantName,
              document: merchantDocument,
              status: merchantStatus,
              default_account_id: accountIdFromMerchant,
            }
          : {
              error:
                merchantMe.body?.message ||
                merchantMe.body?.errors?.[0]?.message ||
                `HTTP ${merchantMe.status}`,
              status: merchantMe.status,
            },
        recipients_endpoint: {
          status: list.status,
          ok: list.ok,
          count_returned: Array.isArray(list.body?.data) ? list.body.data.length : 0,
          first_recipient_id: firstRecipientId,
          account_id_hint: accountIdFromList,
          error: list.ok
            ? null
            : (list.body?.message || list.body?.errors?.[0]?.message || `HTTP ${list.status}`),
        },
        master_recipient_check: masterCheck,
        recipient_check: recipientCheck,
        hint: !list.ok
          ? "A chave foi rejeitada pela Pagar.me. Verifique se está correta e ativa no painel."
          : accountIdMatchesConfigured === false
            ? `Mismatch: chave acessa account_id ${detectedAccountId}, mas PAGARME_ACCOUNT_ID configurado é ${PAGARME_ACCOUNT_ID}. Atualize o secret ou troque a chave.`
            : "A chave é válida. Se um recipient específico falhar, ele pertence a outra master account/ambiente.",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[pagarme-diagnostics] error", e);
    return new Response(
      JSON.stringify({ ok: false, error: e?.message || "Erro inesperado" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});