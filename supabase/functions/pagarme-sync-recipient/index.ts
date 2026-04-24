import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: {
      ...corsHeaders,
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
}

/**
 * Mapeia o status bruto retornado pela Pagar.me para o enum local
 * `payment_recipient_status`.
 *
 * Pagar.me docs (https://docs.pagar.me/reference/recebedores-1):
 * - registration: pré-credenciamento OK, aguardando auto-credenciamento.
 *   Pode transacionar, NÃO pode sacar.
 * - affiliation: aguardando aprovação da Pagar.me (até 72h).
 *   Pode transacionar, NÃO pode sacar.
 * - active: aprovado em todos os estágios. Pode tudo.
 * - refused: recusado.
 * - suspended / blocked / inactive: bloqueado.
 */
function normalizeRecipientStatus(raw: string | null | undefined) {
  const s = String(raw || "").toLowerCase().trim();
  switch (s) {
    case "active":
      return "active";
    case "registration":
      return "registration";
    case "affiliation":
      return "affiliation";
    case "refused":
      return "refused";
    case "suspended":
      return "suspended";
    case "blocked":
      return "blocked";
    case "inactive":
      return "inactive";
    default:
      return "under_review";
  }
}

function canTransact(status: string) {
  return ["active", "registration", "affiliation"].includes(status);
}

function canWithdraw(status: string) {
  return status === "active";
}

/**
 * Sincroniza o status de UM recipient da Pagar.me com o banco local.
 * Pode ser chamada via HTTP (com auth do usuário) ou internamente
 * pelo cron `pagarme-sync-all-recipients` passando `internal_token`.
 */
async function syncRecipient(opts: {
  restaurantId: string;
  externalRecipientId: string;
  // deno-lint-ignore no-explicit-any
  admin: any;
}) {
  const { restaurantId, externalRecipientId, admin } = opts;

  const apiResp = await fetch(
    `https://api.pagar.me/core/v5/recipients/${externalRecipientId}`,
    { headers: { accept: "application/json", authorization: authHeader() } },
  );
  const text = await apiResp.text();
  const json = text ? JSON.parse(text) : {};

  if (!apiResp.ok) {
    return {
      ok: false,
      error: json?.message || `Pagar.me ${apiResp.status}`,
      status: apiResp.status,
    };
  }

  const rawStatus = String(json?.status || "").toLowerCase();
  const normalized = normalizeRecipientStatus(rawStatus);
  const isActive = normalized === "active";

  // Lê o registro atual para apender ao histórico.
  const { data: existing } = await admin
    .from("restaurant_payment_recipients")
    .select("recipient_metadata, recipient_status")
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  const previousStatus = (existing?.recipient_status as string) || null;
  const previousMeta =
    (existing?.recipient_metadata as Record<string, unknown> | null) || {};
  const history = Array.isArray(previousMeta.status_history)
    ? (previousMeta.status_history as Array<Record<string, unknown>>)
    : [];

  const statusChanged = previousStatus !== normalized;
  const newHistory = statusChanged
    ? [
        ...history.slice(-19), // mantém últimos 20
        {
          from: previousStatus,
          to: normalized,
          pagarme_status: rawStatus,
          at: new Date().toISOString(),
        },
      ]
    : history;

  const bankAccount = (json?.default_bank_account ?? {}) as Record<string, unknown>;

  // Atualiza recipient.
  await admin
    .from("restaurant_payment_recipients")
    .update({
      recipient_status: normalized,
      transfer_schedule:
        (json?.transfer_settings as Record<string, unknown> | null)?.transfer_interval ??
        undefined,
      anticipation_enabled:
        (json?.automatic_anticipation_settings as Record<string, unknown> | null)
          ?.enabled ?? undefined,
      bank_account_masked:
        bankAccount?.account_number && bankAccount?.account_check_digit
          ? `****${String(bankAccount.account_number).slice(-4)}-${bankAccount.account_check_digit}`
          : undefined,
      bank_name: (bankAccount?.bank as string) || undefined,
      account_holder_name: (bankAccount?.holder_name as string) || undefined,
      last_synced_at: new Date().toISOString(),
      recipient_metadata: {
        ...previousMeta,
        pagarme_status: rawStatus,
        can_transact: canTransact(normalized),
        can_withdraw: canWithdraw(normalized),
        provider_response: json,
        status_history: newHistory,
        last_status_check_at: new Date().toISOString(),
      },
    })
    .eq("restaurant_id", restaurantId);

  // Quando vira active pela primeira vez → propaga para settings + notifica.
  if (isActive && previousStatus !== "active") {
    const { data: settings } = await admin
      .from("restaurant_payment_settings")
      .select("approved_at, payment_online_enabled")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    await admin
      .from("restaurant_payment_settings")
      .update({
        onboarding_status: "approved",
        approved_at: settings?.approved_at ?? new Date().toISOString(),
        status_reason: null,
        // Se o restaurante não tinha online habilitado ainda, deixa o admin ativar manualmente.
        // Se já tinha pré-marcado, garantimos que está ON.
        payment_online_enabled: settings?.payment_online_enabled ?? true,
      })
      .eq("restaurant_id", restaurantId);
  }

  // Quando vira recusado/suspenso/bloqueado/inativo → marca settings como bloqueado.
  if (["refused", "suspended", "blocked", "inactive"].includes(normalized)) {
    await admin
      .from("restaurant_payment_settings")
      .update({
        onboarding_status: "rejected",
        rejected_at: new Date().toISOString(),
        payment_online_enabled: false,
        status_reason: `Pagar.me marcou a conta como ${rawStatus}.`,
      })
      .eq("restaurant_id", restaurantId);
  }

  return {
    ok: true,
    pagarme_status: rawStatus,
    normalized_status: normalized,
    can_transact: canTransact(normalized),
    can_withdraw: canWithdraw(normalized),
    status_changed: statusChanged,
    became_active: isActive && previousStatus !== "active",
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const restaurantId = String(body.restaurant_id || "");
    if (!restaurantId) {
      return jsonResponse({ error: "restaurant_id required" }, { status: 400 });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Auth: ou token interno do cron, ou usuário dono do restaurante.
    const internalToken = req.headers.get("x-internal-token");
    const isInternal =
      !!internalToken && internalToken === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!isInternal) {
      const authHeaderValue = req.headers.get("Authorization");
      if (!authHeaderValue) {
        return jsonResponse({ error: "Missing Authorization" }, { status: 401 });
      }
      const authClient = createClient(SUPABASE_URL, SERVICE_KEY, {
        global: { headers: { Authorization: authHeaderValue } },
      });
      const { data: userData, error: userErr } = await authClient.auth.getUser();
      if (userErr || !userData?.user) {
        return jsonResponse({ error: "Unauthorized" }, { status: 401 });
      }

      const { data: ownership } = await admin
        .from("restaurants")
        .select("id")
        .eq("id", restaurantId)
        .eq("owner_id", userData.user.id)
        .maybeSingle();
      if (!ownership) {
        // Permite super_admin
        const { data: roleRow } = await admin
          .from("user_roles")
          .select("role")
          .eq("user_id", userData.user.id)
          .eq("role", "super_admin")
          .maybeSingle();
        if (!roleRow) {
          return jsonResponse({ error: "Forbidden" }, { status: 403 });
        }
      }
    }

    const { data: recipient } = await admin
      .from("restaurant_payment_recipients")
      .select("external_recipient_id")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!recipient?.external_recipient_id) {
      return jsonResponse(
        { error: "Recipient ainda não foi criado para este restaurante." },
        { status: 400 },
      );
    }

    const result = await syncRecipient({
      restaurantId,
      externalRecipientId: recipient.external_recipient_id,
      admin,
    });

    if (!result.ok) {
      return jsonResponse({ error: result.error }, { status: result.status || 502 });
    }

    return jsonResponse(result);
  } catch (err) {
    console.error("[pagarme-sync-recipient] error", err);
    return jsonResponse(
      { error: (err as Error).message || "Internal error" },
      { status: 500 },
    );
  }
});