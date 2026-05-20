import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

async function pagarmeFetch(path: string) {
  const res = await fetch(`https://api.pagar.me/core/v5${path}`, {
    headers: { accept: "application/json", authorization: authHeader() },
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const msg = json?.message || json?.errors?.[0]?.message || `Pagar.me ${res.status}`;
    throw new Error(msg);
  }
  return json;
}

function maskAccount(acc?: string | null, dv?: string | null) {
  if (!acc) return null;
  const v = String(acc).replace(/\D/g, "");
  if (!v) return null;
  return `••••${v.slice(-4)}${dv ? `-${dv}` : ""}`;
}

function maskDoc(doc: string) {
  const d = doc.replace(/\D/g, "");
  if (d.length === 11) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  if (d.length === 14) return `**.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-**`;
  return null;
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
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
    const userId = userData.user.id;

    const body = await req.json();
    const { restaurant_id, recipient_id, accepted_fees } = body || {};
    if (!restaurant_id || !recipient_id) {
      return new Response(JSON.stringify({ error: "restaurant_id e recipient_id são obrigatórios." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cleanRecipientId = String(recipient_id).trim();
    if (!/^(re|rp)_[A-Za-z0-9]+$/.test(cleanRecipientId)) {
      return new Response(
        JSON.stringify({
          error:
            "ID inválido. Recipient IDs da Pagar.me começam com 're_' ou 'rp_'. Não use o ID da conta bancária (ba_…).",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    // Permite super_admin vincular qualquer restaurante; demais usuários precisam ser owner.
    const { data: isSuperAdmin } = await admin.rpc("has_role", {
      _user_id: userId,
      _role: "super_admin",
    });

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id, owner_id, name")
      .eq("id", restaurant_id)
      .maybeSingle();
    if (!restaurant || (restaurant.owner_id !== userId && !isSuperAdmin)) {
      return new Response(JSON.stringify({ error: "Restaurante não encontrado ou sem permissão." }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Verifica recipient na Pagar.me
    let recipient: any;
    try {
      recipient = await pagarmeFetch(`/recipients/${cleanRecipientId}`);
    } catch (e: any) {
      console.error("[pagarme-link-recipient] recipient lookup", e);
      return new Response(
        JSON.stringify({
          error: "Não foi possível consultar este recipient na Pagar.me.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const status = String(recipient?.status || "").toLowerCase();
    // Status reais da Pagar.me (https://docs.pagar.me/reference/recebedores-1):
    // - active: aprovado em todos os estágios → pode tudo
    // - registration / affiliation: pode transacionar mas NÃO pode sacar (até 72h)
    // - refused / suspended / blocked / inactive: bloqueado
    const VALID_STATUSES = [
      "active",
      "registration",
      "affiliation",
      "refused",
      "suspended",
      "blocked",
      "inactive",
    ];
    const normalizedStatus = VALID_STATUSES.includes(status) ? status : "under_review";
    const isFullyActive = normalizedStatus === "active";
    const canTransact = ["active", "registration", "affiliation"].includes(normalizedStatus);

    const bankAccount = recipient?.default_bank_account || {};
    const reg = recipient?.register_information || {};
    const docNumber = reg?.document || "";
    const legalName = reg?.company_name || reg?.name || restaurant.name || "";

    // Persist recipient
    const { error: recipientUpsertError } = await admin
      .from("restaurant_payment_recipients")
      .upsert(
        {
          restaurant_id,
          provider: "pagarme",
          external_recipient_id: cleanRecipientId,
          external_account_id: bankAccount?.id || null,
          legal_name: legalName,
          account_holder_name: bankAccount?.holder_name || null,
          bank_name: bankAccount?.bank || null,
          bank_account_masked: maskAccount(bankAccount?.account_number, bankAccount?.account_check_digit),
          document_number_masked: maskDoc(docNumber),
          transfer_schedule: recipient?.transfer_settings?.transfer_interval || "daily",
          anticipation_enabled: false,
          recipient_status: normalizedStatus as
            | "active"
            | "registration"
            | "affiliation"
            | "refused"
            | "suspended"
            | "blocked"
            | "inactive"
            | "under_review",
          last_synced_at: new Date().toISOString(),
          recipient_metadata: {
            linked_existing: true,
            provider_response: recipient,
            accepted_fees,
            pagarme_status: status,
            can_transact: canTransact,
            can_withdraw: isFullyActive,
          },
        },
        { onConflict: "restaurant_id" },
      );
    if (recipientUpsertError) throw new Error(recipientUpsertError.message);

    // Update settings
    const { data: existingSettings } = await admin
      .from("restaurant_payment_settings")
      .select("*")
      .eq("restaurant_id", restaurant_id)
      .maybeSingle();

    // Settings: só vira "approved" quando active de verdade.
    // affiliation/registration ficam como "in_review" — o restaurante já
    // pode aceitar pagamentos (UI separada via canTransact), mas o painel
    // mostra "Em análise (até 72h)".
    const onboardingStatus = isFullyActive ? "approved" : "in_review";

    await admin.from("restaurant_payment_settings").upsert(
      {
        restaurant_id,
        provider: "pagarme",
        onboarding_status: onboardingStatus,
        onboarding_step: 4,
        last_submitted_at: new Date().toISOString(),
        approved_at: isFullyActive ? new Date().toISOString() : existingSettings?.approved_at || null,
        status_reason: isFullyActive
          ? null
          : `Recipient na Pagar.me em status "${status}". ${
              canTransact
                ? "Pode receber pagamentos, aguardando aprovação para liberar saques (até 72h)."
                : "Não pode receber pagamentos até resolver com a Pagar.me."
            }`,
        pix_enabled: existingSettings?.pix_enabled ?? true,
        card_enabled: existingSettings?.card_enabled ?? true,
        card_installments_enabled: existingSettings?.card_installments_enabled ?? true,
        card_installments_max: existingSettings?.card_installments_max ?? 6,
        // Online só liga quando o restaurante já marcou ativo + recipient permite transacionar.
        payment_online_enabled: canTransact ? (existingSettings?.payment_online_enabled ?? false) : false,
        fallback_to_offline: existingSettings?.fallback_to_offline ?? true,
        platform_fee_mode: existingSettings?.platform_fee_mode ?? "percentage",
        // Garante mínimo de 1,5% mesmo se o registro existente vier zerado.
        // Antes, `??` mantinha 0 quando havia uma linha pré-criada com default 0, fazendo
        // com que o split nunca fosse aplicado.
        platform_fee_percentage: Math.max(
          Number(existingSettings?.platform_fee_percentage ?? 0) || 0,
          Number(accepted_fees?.platform_pct ?? 1.5) || 0,
          1.5,
        ),
        platform_fee_fixed_amount: Number(
          existingSettings?.platform_fee_fixed_amount ?? (accepted_fees?.platform_fixed ?? 0),
        ),
        onboarding_payload: {
          ...(existingSettings?.onboarding_payload || {}),
          linked_existing: true,
          recipient_id: cleanRecipientId,
        },
      },
      { onConflict: "restaurant_id" },
    );

    return new Response(
      JSON.stringify({
        success: true,
        recipient_id: cleanRecipientId,
        provider_status: status,
        onboarding_status: onboardingStatus,
        is_approved: isFullyActive,
        can_transact: canTransact,
        can_withdraw: isFullyActive,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[pagarme-link-recipient] error", e);
    console.error("[pagarme-link-recipient] error", e);
    return new Response(JSON.stringify({ success: false, error: "internal_error" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});