import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;

function onlyDigits(value?: string | null) {
  return (value || "").replace(/\D/g, "");
}

function isValidCPF(value: string) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let d1 = 11 - (sum % 11); if (d1 >= 10) d1 = 0;
  if (d1 !== Number(cpf[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  let d2 = 11 - (sum % 11); if (d2 >= 10) d2 = 0;
  return d2 === Number(cpf[10]);
}

function isValidCNPJ(value: string) {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;
  const calc = (slice: number) => {
    let sum = 0; let pos = slice - 7;
    for (let i = slice; i >= 1; i--) {
      sum += Number(cnpj[slice - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(cnpj[12]) && calc(13) === Number(cnpj[13]);
}

function authHeader() {
  return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`;
}

async function pagarmeFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.pagar.me/core/v5${path}`, {
    ...init,
    headers: {
      accept: "application/json",
      authorization: authHeader(),
      "content-type": "application/json",
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const msg = json?.message || json?.errors?.[0]?.message || `Pagar.me ${res.status}`;
    const err = new Error(msg) as Error & { provider?: any; status?: number };
    err.provider = json;
    err.status = res.status;
    throw err;
  }
  return json;
}

function maskBank(account: string, dv: string) {
  const acc = onlyDigits(account);
  if (!acc) return null;
  const visible = acc.slice(-4);
  return `••••${visible}-${dv}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHdr = req.headers.get("Authorization");
    if (!authHdr?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHdr } } });
    const token = authHdr.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await userClient.auth.getClaims(token);
    if (claimsErr || !claims?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const userId = claims.claims.sub;

    const body = await req.json();
    const { restaurant_id, company, documents, bank, accepted_fees } = body || {};
    if (!restaurant_id || !company || !documents || !bank) {
      return new Response(JSON.stringify({ error: "Payload incompleto" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Validação explícita dos documentos obrigatórios — evita falha silenciosa na Pagar.me.
    const requiredDocs: { key: string; label: string }[] = [
      { key: "identity_doc_url", label: "Documento de identidade (frente)" },
      { key: "identity_doc_back_url", label: "Documento de identidade (verso)" },
      { key: "address_proof_url", label: "Comprovante de endereço" },
      { key: "selfie_url", label: "Selfie com documento" },
    ];
    if (company.legal_type === "pj") {
      requiredDocs.push({ key: "social_contract_url", label: "Contrato social" });
    }
    const missingDocs = requiredDocs.filter(({ key }) => {
      const value = (documents as Record<string, unknown>)[key];
      return typeof value !== "string" || value.trim() === "";
    });
    if (missingDocs.length > 0) {
      const list = missingDocs.map((d) => d.label).join(", ");
      return new Response(
        JSON.stringify({
          error: `Documentos obrigatórios ausentes: ${list}.`,
          code: "MISSING_DOCUMENTS",
          missing: missingDocs.map((d) => d.key),
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: restaurant } = await admin.from("restaurants").select("id, owner_id, name").eq("id", restaurant_id).maybeSingle();
    if (!restaurant || restaurant.owner_id !== userId) {
      return new Response(JSON.stringify({ error: "Restaurante não encontrado ou sem permissão." }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Validate document
    const doc = onlyDigits(company.document);
    if (company.legal_type === "pf" && !isValidCPF(doc)) {
      return new Response(JSON.stringify({ error: "CPF inválido." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (company.legal_type === "pj" && !isValidCNPJ(doc)) {
      return new Response(JSON.stringify({ error: "CNPJ inválido." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const phone = onlyDigits(company.phone);
    const phoneArea = phone.slice(-11, -9);
    const phoneNum = phone.slice(-9);

    const registerInformation = company.legal_type === "pf"
      ? {
          type: "individual",
          document: doc,
          name: company.legal_name,
          email: company.email,
          monthly_income: Math.round(Number(company.monthly_revenue || 0) * 100),
          professional_occupation: "Comércio",
          phone_numbers: [{ ddd: phoneArea, number: phoneNum, type: "mobile" }],
          address: {
            street: company.street,
            complementary: company.complement || "S/N",
            street_number: company.number,
            neighborhood: company.neighborhood,
            city: company.city,
            state: company.state,
            zip_code: onlyDigits(company.cep),
            reference_point: "N/A",
          },
        }
      : {
          type: "corporation",
          document: doc,
          company_name: company.legal_name,
          trading_name: company.trading_name || company.legal_name,
          email: company.email,
          annual_revenue: Math.round(Number(company.monthly_revenue || 0) * 12 * 100),
          corporation_type: "limited",
          founding_date: "2020-01-01",
          phone_numbers: [{ ddd: phoneArea, number: phoneNum, type: "mobile" }],
          main_address: {
            street: company.street,
            complementary: company.complement || "S/N",
            street_number: company.number,
            neighborhood: company.neighborhood,
            city: company.city,
            state: company.state,
            zip_code: onlyDigits(company.cep),
            reference_point: "N/A",
          },
          managing_partners: [
            {
              type: "individual",
              document: doc,
              name: company.legal_name,
              email: company.email,
              mother_name: "Não informado",
              birthdate: "1990-01-01",
              monthly_income: Math.round(Number(company.monthly_revenue || 0) * 100),
              professional_occupation: "Sócio",
              self_declared_legal_representative: true,
              phone_numbers: [{ ddd: phoneArea, number: phoneNum, type: "mobile" }],
              address: {
                street: company.street,
                complementary: company.complement || "S/N",
                street_number: company.number,
                neighborhood: company.neighborhood,
                city: company.city,
                state: company.state,
                zip_code: onlyDigits(company.cep),
                reference_point: "N/A",
              },
            },
          ],
        };

    const recipientPayload = {
      register_information: registerInformation,
      default_bank_account: {
        holder_name: bank.holder_name,
        holder_type: bank.holder_type === "pf" ? "individual" : "corporation",
        holder_document: onlyDigits(bank.holder_document),
        bank: bank.bank_code,
        branch_number: onlyDigits(bank.agency),
        branch_check_digit: bank.agency_dv ? onlyDigits(bank.agency_dv) : undefined,
        account_number: onlyDigits(bank.account),
        account_check_digit: onlyDigits(bank.account_dv),
        type: bank.type === "savings" ? "savings" : "checking",
      },
      transfer_settings: {
        transfer_enabled: true,
        transfer_interval: "daily",
      },
      code: restaurant_id,
      metadata: { restaurant_id, owner_id: userId },
    };

    let pagarmeRecipient: any;
    let providerError: string | null = null;
    try {
      pagarmeRecipient = await pagarmeFetch("/recipients", {
        method: "POST",
        body: JSON.stringify(recipientPayload),
      });
    } catch (e: any) {
      console.error("[pagarme-create-recipient] provider error", e?.provider || e?.message);
      providerError = e?.message || "Falha ao registrar na Pagar.me.";
    }

    const recipientId = pagarmeRecipient?.id || null;
    const accountId = pagarmeRecipient?.default_bank_account?.id || null;
    // Status real retornado pela Pagar.me. Mantemos o valor literal quando reconhecido
    // — assim a UI sabe distinguir "registration" / "affiliation" / "active".
    const rawProviderStatus = String(pagarmeRecipient?.status || "").toLowerCase();
    const RECOGNIZED = [
      "active",
      "registration",
      "affiliation",
      "refused",
      "suspended",
      "blocked",
      "inactive",
    ];
    const recipientStatus = recipientId
      ? (RECOGNIZED.includes(rawProviderStatus) ? rawProviderStatus : "under_review")
      : "pending";
    const canTransactRecipient = ["active", "registration", "affiliation"].includes(
      recipientStatus,
    );

    // Persist recipient
    const { error: recipientUpsertError } = await admin.from("restaurant_payment_recipients").upsert({
      restaurant_id,
      provider: "pagarme",
      external_recipient_id: recipientId,
      external_account_id: accountId,
      legal_name: company.legal_name,
      account_holder_name: bank.holder_name,
      bank_name: bank.bank_code,
      bank_account_masked: maskBank(bank.account, bank.account_dv),
      document_number_masked: doc.length === 11
        ? `***.${doc.slice(3, 6)}.${doc.slice(6, 9)}-**`
        : `**.${doc.slice(2, 5)}.${doc.slice(5, 8)}/${doc.slice(8, 12)}-**`,
      transfer_schedule: "daily",
      anticipation_enabled: false,
      recipient_status: recipientStatus as
        | "active"
        | "registration"
        | "affiliation"
        | "refused"
        | "suspended"
        | "blocked"
        | "inactive"
        | "under_review"
        | "pending",
      last_synced_at: new Date().toISOString(),
      recipient_metadata: {
        provider_response: pagarmeRecipient || null,
        provider_error: providerError,
        accepted_fees,
        bank: { code: bank.bank_code, agency: bank.agency, agency_dv: bank.agency_dv, type: bank.type },
        pagarme_status: rawProviderStatus,
        can_transact: canTransactRecipient,
        can_withdraw: recipientStatus === "active",
      },
    }, { onConflict: "restaurant_id" });
    if (recipientUpsertError) throw new Error(recipientUpsertError.message);

    // Persist documents
    const docs = [
      { type: "identity", url: documents.identity_doc_url },
      { type: "identity_back", url: documents.identity_doc_back_url },
      { type: "address_proof", url: documents.address_proof_url },
      { type: "selfie", url: documents.selfie_url },
      { type: "social_contract", url: documents.social_contract_url },
    ].filter((d) => d.url);
    const docInsertErrors: { type: string; message: string }[] = [];
    for (const d of docs) {
      const { error: docInsertError } = await admin.from("restaurant_payment_documents").insert({
        restaurant_id,
        provider: "pagarme",
        document_type: d.type,
        file_path: d.url,
        status: "submitted",
        submitted_at: new Date().toISOString(),
        metadata: { source: "wizard" },
      });
      if (docInsertError) {
        console.error(`[pagarme-create-recipient] failed to persist document ${d.type}`, docInsertError);
        docInsertErrors.push({ type: d.type, message: docInsertError.message });
      }
    }
    if (docInsertErrors.length > 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Falha ao registrar ${docInsertErrors.length} documento(s). Tente novamente ou contate o suporte.`,
          code: "DOCUMENT_PERSIST_FAILED",
          details: docInsertErrors,
        }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Update settings to in_review
    const { data: existingSettings } = await admin
      .from("restaurant_payment_settings")
      .select("*")
      .eq("restaurant_id", restaurant_id)
      .maybeSingle();

    await admin.from("restaurant_payment_settings").upsert({
      restaurant_id,
      provider: "pagarme",
      onboarding_status: providerError ? "draft" : "in_review",
      onboarding_step: 4,
      last_submitted_at: new Date().toISOString(),
      status_reason: providerError,
      pix_enabled: existingSettings?.pix_enabled ?? true,
      card_enabled: existingSettings?.card_enabled ?? true,
      card_installments_enabled: existingSettings?.card_installments_enabled ?? true,
      card_installments_max: existingSettings?.card_installments_max ?? 6,
      fallback_to_offline: existingSettings?.fallback_to_offline ?? true,
      platform_fee_mode: existingSettings?.platform_fee_mode ?? "percentage",
      // Garante mínimo de 1,5% mesmo quando o registro pré-existente está zerado.
      platform_fee_percentage: Math.max(
        Number(existingSettings?.platform_fee_percentage ?? 0) || 0,
        Number(accepted_fees?.platform_pct ?? 1.5) || 0,
        1.5,
      ),
      platform_fee_fixed_amount: Number(
        existingSettings?.platform_fee_fixed_amount ?? (accepted_fees?.platform_fixed ?? 0),
      ),
      onboarding_payload: { company, bank: { ...bank, account: undefined, account_dv: undefined }, accepted_fees },
    }, { onConflict: "restaurant_id" });

    if (providerError) {
      return new Response(JSON.stringify({ success: false, error: providerError }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Dispara um sync proativo do recipient para puxar o status verdadeiro
    // imediatamente após a criação. A Pagar.me às vezes leva alguns segundos
    // para processar a aprovação inicial — sem isso o painel mostraria
    // "in_review" mesmo quando o recipient já está em affiliation/active.
    // Fire-and-forget: não bloqueia a resposta nem falha o fluxo.
    try {
      void fetch(`${SUPABASE_URL}/functions/v1/pagarme-sync-recipient`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-token": SERVICE_KEY,
        },
        body: JSON.stringify({ restaurant_id }),
      });
    } catch (syncErr) {
      console.warn("[pagarme-create-recipient] post-create sync dispatch failed", syncErr);
    }

    return new Response(JSON.stringify({ success: true, recipient_id: recipientId, status: "in_review" }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("[pagarme-create-recipient] error", e);
    return new Response(JSON.stringify({ success: false, error: e?.message || "Erro inesperado" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});