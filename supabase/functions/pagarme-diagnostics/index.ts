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

    type Issue = {
      severity: "error" | "warning" | "info";
      code: string;
      title: string;
      detail: string;
      steps: string[];
    };
    const issues: Issue[] = [];

    // 1) Chave inválida
    if (!list.ok) {
      issues.push({
        severity: "error",
        code: "invalid_key",
        title: "Chave da Pagar.me rejeitada",
        detail:
          list.body?.message ||
          list.body?.errors?.[0]?.message ||
          `A Pagar.me devolveu HTTP ${list.status} ao listar recipients.`,
        steps: [
          "Acesse o painel da Pagar.me/Stone → Configurações → Chaves de API.",
          "Copie a Secret Key (sk_…) ativa da conta correta.",
          "Atualize o secret PAGARME_SECRET_KEY no Lovable Cloud.",
          "Rode o diagnóstico novamente.",
        ],
      });
    }

    // 2) Mismatch de account_id configurado
    if (list.ok && accountIdMatchesConfigured === false) {
      issues.push({
        severity: "error",
        code: "account_mismatch",
        title: "Master account divergente",
        detail: `A chave atual pertence à conta ${detectedAccountId}, mas o secret PAGARME_ACCOUNT_ID está configurado como ${PAGARME_ACCOUNT_ID}. Tudo o que for criado/consultado será na conta da chave, não na configurada.`,
        steps: [
          `Decida qual é a conta correta da plataforma.`,
          `Se a chave atual está certa: atualize PAGARME_ACCOUNT_ID para ${detectedAccountId}.`,
          `Se o ID configurado está certo: gere uma nova Secret Key na conta ${PAGARME_ACCOUNT_ID} e atualize PAGARME_SECRET_KEY.`,
          "Garanta que PAGARME_MASTER_RECIPIENT_ID também pertence à mesma conta.",
        ],
      });
    }

    // 3) Master recipient inacessível
    if (masterCheck && masterCheck.ok === false) {
      const isAuth = masterCheck.status === 401 || masterCheck.status === 403 ||
        /authorization/i.test(String(masterCheck.error || ""));
      issues.push({
        severity: "error",
        code: isAuth ? "master_recipient_wrong_account" : "master_recipient_not_found",
        title: isAuth
          ? "Master recipient pertence a outra conta"
          : "Master recipient não encontrado",
        detail: isAuth
          ? `A chave atual não tem permissão para acessar ${masterCheck.recipient_id}. Esse recipient está em outra master account ou outro ambiente (test/live).`
          : `O recipient ${masterCheck.recipient_id} não existe na conta atual (HTTP ${masterCheck.status}).`,
        steps: [
          "Confirme em qual conta da Pagar.me esse recipient foi criado.",
          "Compare o ambiente: chaves sk_test_… só leem recipients de teste; sk_live_… só leem produção.",
          "Se necessário, crie um novo master recipient na conta correta e atualize PAGARME_MASTER_RECIPIENT_ID.",
        ],
      });
    }

    // 4) Recipient testado inacessível
    if (recipientCheck && recipientCheck.ok === false) {
      const isAuth = recipientCheck.status === 401 || recipientCheck.status === 403 ||
        /authorization/i.test(String(recipientCheck.error || ""));
      const expectedEnv = environmentFromKey;
      const looksLikeTestId = /^(re|rp)_[A-Za-z0-9]{20,}/.test(recipientCheck.recipient_id);
      issues.push({
        severity: "error",
        code: isAuth ? "recipient_wrong_account" : "recipient_not_found",
        title: isAuth
          ? "Recipient pertence a outra conta ou outro ambiente"
          : "Recipient não encontrado nesta conta",
        detail: isAuth
          ? `A chave configurada (ambiente ${expectedEnv}) não consegue acessar ${recipientCheck.recipient_id}. As duas causas mais comuns são: (a) o recipient foi criado em outro ambiente (${expectedEnv === "test" ? "live" : "test"}), ou (b) ele pertence a outra master account da Pagar.me.`
          : `O recipient ${recipientCheck.recipient_id} não existe na conta atual (HTTP ${recipientCheck.status}).`,
        steps: [
          `1. Abra o painel da Pagar.me/Stone usando o login da conta onde esse recipient foi criado.`,
          `2. Verifique no canto superior se o ambiente é ${expectedEnv === "test" ? "Sandbox/Teste" : "Produção"} (mesmo da chave atual).`,
          `3. Se o ambiente diverge, troque a chave para o ambiente correto (sk_${expectedEnv === "test" ? "live" : "test"}_…) ou peça um recipient do ambiente ${expectedEnv}.`,
          `4. Se a conta diverge, gere a Secret Key dessa conta e atualize PAGARME_SECRET_KEY.`,
          `5. Confirme que ${PAGARME_ACCOUNT_ID ? `PAGARME_ACCOUNT_ID (${PAGARME_ACCOUNT_ID})` : "PAGARME_ACCOUNT_ID"} corresponde à mesma conta.`,
        ],
      });
    }

    // 5) Ambiente desconhecido (chave fora do padrão)
    if (environmentFromKey === "unknown" && list.ok) {
      issues.push({
        severity: "warning",
        code: "unknown_environment",
        title: "Não foi possível detectar o ambiente da chave",
        detail:
          "A PAGARME_SECRET_KEY não começa com sk_test_ nem sk_live_, então não dá pra distinguir test de live só pelo prefixo.",
        steps: [
          "Confirme no painel da Pagar.me se a chave é de Sandbox ou Produção.",
          "Considere regenerar a chave para usar o formato padrão sk_test_… ou sk_live_….",
        ],
      });
    }

    if (issues.length === 0 && list.ok) {
      issues.push({
        severity: "info",
        code: "all_good",
        title: "Chave válida e sem mismatches detectados",
        detail: detectedAccountId
          ? `A chave acessa a conta ${detectedAccountId}.`
          : "A chave é válida.",
        steps: [
          "Você pode prosseguir com criação de recipients e cobranças.",
          "Se um recipient específico falhar, teste o ID acima para confirmar a qual conta ele pertence.",
        ],
      });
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
        issues,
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