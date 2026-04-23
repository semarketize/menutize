import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;
const PAGARME_MASTER_RECIPIENT_ID = Deno.env.get("PAGARME_MASTER_RECIPIENT_ID") || "";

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
  if (!res.ok) throw new Error(json?.message || json?.errors?.[0]?.message || `Pagar.me ${res.status}`);
  return json;
}

async function tokenizeTestCard(cardNumber: string) {
  const publicKey = Deno.env.get("PAGARME_PUBLIC_KEY") || "";
  if (!publicKey) throw new Error("PAGARME_PUBLIC_KEY ausente para tokenizar cartão");
  const res = await fetch(`https://api.pagar.me/core/v5/tokens?appId=${publicKey}`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({
      type: "card",
      card: {
        number: cardNumber,
        holder_name: "Teste E2E",
        exp_month: 12,
        exp_year: 30,
        cvv: "123",
      },
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Tokenização falhou: ${json?.message || res.status}`);
  return json.id as string;
}

async function callFn(supabase: any, name: string, body: any) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    return { ok: false, error: error.message, data };
  }
  return { ok: true, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  // Auth: somente superadministradores podem invocar este teste E2E
  const authHdr = req.headers.get("Authorization");
  if (!authHdr?.startsWith("Bearer ")) {
    return new Response(
      JSON.stringify({ success: false, error: "Unauthorized: faça login como superadministrador." }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
  try {
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHdr } },
    });
    const token = authHdr.replace("Bearer ", "");
    const { data: claims, error: claimsErr } = await userClient.auth.getClaims(token);
    if (claimsErr || !claims?.claims?.sub) {
      return new Response(
        JSON.stringify({ success: false, error: "Unauthorized: token inválido." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    const adminCheck = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: isSuper, error: roleErr } = await adminCheck.rpc("has_role", {
      _user_id: claims.claims.sub,
      _role: "super_admin",
    });
    if (roleErr || isSuper !== true) {
      return new Response(
        JSON.stringify({ success: false, error: "Forbidden: apenas superadministradores podem rodar o teste E2E." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
  } catch (e) {
    return new Response(
      JSON.stringify({ success: false, error: `Falha ao validar permissão: ${(e as Error).message}` }),
      { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const report: Record<string, unknown> = {
    started_at: new Date().toISOString(),
    pagarme_master_recipient_id_set: Boolean(PAGARME_MASTER_RECIPIENT_ID),
    steps: [] as Array<Record<string, unknown>>,
  };
  const log = (step: string, payload: Record<string, unknown>) => {
    (report.steps as any[]).push({ step, ...payload });
    console.log(`[e2e] ${step}`, JSON.stringify(payload));
  };

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  let restoreSettings: any = null;
  let restoreRecipient: any = null;
  let createdSettings = false;
  let createdRecipient = false;
  let testOrderPixId: string | null = null;
  let testOrderCardId: string | null = null;
  let resolvedRestaurantId: string | null = null;

  try {
    // Validar que estamos usando chaves sandbox antes de qualquer coisa
    if (!PAGARME_SECRET_KEY || !PAGARME_SECRET_KEY.startsWith("sk_test_")) {
      throw new Error(
        "Esta rotina é só para sandbox. Configure PAGARME_SECRET_KEY com a chave sk_test_… " +
        "(Dashboard Pagar.me → Configurações → Chaves de API → Sandbox) antes de rodar. " +
        "Rodar com chave sk_live_ geraria cobranças reais.",
      );
    }
    const publicKey = Deno.env.get("PAGARME_PUBLIC_KEY") || "";
    if (publicKey && !publicKey.startsWith("pk_test_")) {
      log("public_key_warning", {
        message: "PAGARME_PUBLIC_KEY não parece ser sandbox (pk_test_). O teste de cartão pode falhar.",
      });
    }

    // Aceitar restaurant_id tanto do body quanto da query
    const url = new URL(req.url);
    let restaurantId = url.searchParams.get("restaurant_id");
    if (!restaurantId && req.headers.get("content-type")?.includes("application/json")) {
      try {
        const body = await req.json();
        if (body && typeof body.restaurant_id === "string") {
          restaurantId = body.restaurant_id;
        }
      } catch {
        // body vazio ou inválido — ignora
      }
    }
    if (!restaurantId) throw new Error("Passe restaurant_id no body ou ?restaurant_id=<uuid> na query");
    resolvedRestaurantId = restaurantId;

    if (!PAGARME_MASTER_RECIPIENT_ID) {
      throw new Error("PAGARME_MASTER_RECIPIENT_ID não configurado — configure o secret antes de testar split.");
    }

    // 1. Verificar restaurante
    const { data: rest, error: restErr } = await supabase
      .from("restaurants").select("id,name").eq("id", restaurantId).maybeSingle();
    if (restErr || !rest) throw new Error("Restaurante não encontrado");
    log("restaurant_loaded", { id: rest.id, name: rest.name });

    // 2. Snapshot e simular settings + recipient APROVADOS (usando o master como destino do "lojista" de teste)
    const { data: existingSettings } = await supabase
      .from("restaurant_payment_settings").select("*").eq("restaurant_id", restaurantId).maybeSingle();
    const { data: existingRecipient } = await supabase
      .from("restaurant_payment_recipients").select("*").eq("restaurant_id", restaurantId).maybeSingle();
    restoreSettings = existingSettings;
    restoreRecipient = existingRecipient;

    const testSettings = {
      restaurant_id: restaurantId,
      provider: "pagarme",
      onboarding_status: "approved",
      payment_online_enabled: true,
      pix_enabled: true,
      card_enabled: true,
      card_installments_enabled: true,
      card_installments_max: 6,
      platform_fee_mode: "percentage_plus_fixed",
      platform_fee_percentage: 2.99,
      platform_fee_fixed_amount: 0.5,
      fallback_to_offline: true,
      onboarding_step: 4,
      approved_at: new Date().toISOString(),
      last_synced_at: new Date().toISOString(),
    };

    if (existingSettings) {
      await supabase.from("restaurant_payment_settings").update(testSettings).eq("restaurant_id", restaurantId);
    } else {
      await supabase.from("restaurant_payment_settings").insert(testSettings);
      createdSettings = true;
    }

    const testRecipient = {
      restaurant_id: restaurantId,
      provider: "pagarme",
      external_recipient_id: PAGARME_MASTER_RECIPIENT_ID, // mesmo recipient para teste de split
      recipient_status: "active",
      legal_name: "Restaurante Teste E2E",
      bank_account_masked: "****-****",
      account_holder_name: "Teste E2E",
      transfer_schedule: "daily",
      anticipation_enabled: false,
      last_synced_at: new Date().toISOString(),
    };

    if (existingRecipient) {
      await supabase.from("restaurant_payment_recipients").update(testRecipient).eq("restaurant_id", restaurantId);
    } else {
      await supabase.from("restaurant_payment_recipients").insert(testRecipient);
      createdRecipient = true;
    }
    log("test_settings_applied", { fee_pct: 2.99, fee_fixed: 0.5 });

    // 3. Criar pedido teste para PIX (R$ 50)
    const pixTotal = 50;
    const { data: pixOrder, error: pixOrdErr } = await supabase.from("orders").insert({
      restaurant_id: restaurantId,
      order_type: "delivery",
      status: "pending",
      payment_status: "awaiting_payment",
      payment_method: "pix",
      customer_name: "Cliente Teste PIX",
      customer_phone: "11999990001",
      customer_cpf: "11144477735", // CPF válido teste
      subtotal: pixTotal,
      total_amount: pixTotal,
      delivery_fee: 0,
      items: [{ product_id: crypto.randomUUID(), id: crypto.randomUUID(), name: "Item teste PIX", price: pixTotal, quantity: 1 }],
      notes: "[E2E TEST]",
    }).select().single();
    if (pixOrdErr || !pixOrder) throw new Error(`Falha criar order PIX: ${pixOrdErr?.message}`);
    testOrderPixId = pixOrder.id;
    log("pix_order_created", { id: pixOrder.id, order_number: pixOrder.order_number });

    // 4. Chamar pagarme-create-pix-payment
    const pixCall = await callFn(supabase, "pagarme-create-pix-payment", { order_id: pixOrder.id });
    log("pix_function_response", { ok: pixCall.ok, data: pixCall.data, error: pixCall.error });

    // 5. Ler order + transaction PIX
    const { data: pixOrderAfter } = await supabase.from("orders").select("*").eq("id", pixOrder.id).single();
    const { data: pixTx } = await supabase.from("payment_transactions").select("*").eq("order_id", pixOrder.id).maybeSingle();
    log("pix_persisted", {
      order_payment_status: pixOrderAfter?.payment_status,
      payment_split_snapshot: pixOrderAfter?.payment_split_snapshot,
      transaction: pixTx ? {
        provider: pixTx.provider,
        method: pixTx.payment_method,
        status: pixTx.transaction_status,
        gross: Number(pixTx.amount_gross),
        net: Number(pixTx.amount_net),
        platform_fee: Number(pixTx.platform_fee_amount),
        external_checkout_id: pixTx.external_checkout_id,
        external_pix_id: pixTx.external_pix_id,
        split_snapshot: pixTx.split_snapshot,
      } : null,
    });

    const expectedFee = +(pixTotal * 0.0299 + 0.5).toFixed(2); // 2.99 % + R$0,50
    const expectedNet = +(pixTotal - expectedFee).toFixed(2);
    log("pix_expected_split", { gross: pixTotal, expected_platform_fee: expectedFee, expected_net: expectedNet });

    // 6. Cartão (se PAGARME_PUBLIC_KEY estiver configurado)
    let cardToken: string | null = null;
    try {
      cardToken = await tokenizeTestCard("4000000000000010"); // sandbox aprovado
    } catch (e: any) {
      log("card_token_error", { error: e.message, hint: "Confirme PAGARME_PUBLIC_KEY e que a chave é de sandbox" });
    }

    if (cardToken) {
      const cardTotal = 100;
      const { data: cardOrder } = await supabase.from("orders").insert({
        restaurant_id: restaurantId,
        order_type: "delivery",
        status: "pending",
        payment_status: "awaiting_payment",
        payment_method: "credit_card",
        customer_name: "Cliente Teste Cartão",
        customer_phone: "11999990002",
        customer_cpf: "11144477735",
        subtotal: cardTotal,
        total_amount: cardTotal,
        delivery_fee: 0,
      items: [{ product_id: crypto.randomUUID(), id: crypto.randomUUID(), name: "Item teste cartão", price: cardTotal, quantity: 1 }],
        notes: "[E2E TEST]",
      }).select().single();
      if (cardOrder) {
        testOrderCardId = cardOrder.id;
        log("card_order_created", { id: cardOrder.id, order_number: cardOrder.order_number });

        const cardCall = await callFn(supabase, "pagarme-create-card-token-payment", {
          order_id: cardOrder.id,
          card_token: cardToken,
          installments: 1,
          holder_name: "Teste E2E",
          holder_document: "11144477735",
        });
        log("card_function_response", { ok: cardCall.ok, data: cardCall.data, error: cardCall.error });

        const { data: cardOrderAfter } = await supabase.from("orders").select("*").eq("id", cardOrder.id).single();
        const { data: cardTx } = await supabase.from("payment_transactions").select("*").eq("order_id", cardOrder.id).maybeSingle();
        log("card_persisted", {
          order_payment_status: cardOrderAfter?.payment_status,
          paid_at: cardOrderAfter?.paid_at,
          payment_split_snapshot: cardOrderAfter?.payment_split_snapshot,
          transaction: cardTx ? {
            status: cardTx.transaction_status,
            gross: Number(cardTx.amount_gross),
            net: Number(cardTx.amount_net),
            platform_fee: Number(cardTx.platform_fee_amount),
            external_charge_id: cardTx.external_charge_id,
            paid_at: cardTx.paid_at,
          } : null,
        });

        const expFeeCard = +(cardTotal * 0.0299 + 0.5).toFixed(2);
        log("card_expected_split", { gross: cardTotal, expected_platform_fee: expFeeCard, expected_net: +(cardTotal - expFeeCard).toFixed(2) });
      }
    }

    return new Response(JSON.stringify({ success: true, report }, null, 2), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    log("error", { message: error.message });
    return new Response(JSON.stringify({ success: false, error: error.message, report }, null, 2), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } finally {
    // Cleanup: restaura settings/recipient e remove pedidos teste
    try {
      if (createdSettings && resolvedRestaurantId) {
        await supabase.from("restaurant_payment_settings").delete().eq("restaurant_id", resolvedRestaurantId);
      } else if (restoreSettings) {
        const { id, created_at, ...rest } = restoreSettings;
        await supabase.from("restaurant_payment_settings").update(rest).eq("id", id);
      }
      if (createdRecipient && resolvedRestaurantId) {
        await supabase.from("restaurant_payment_recipients").delete().eq("restaurant_id", resolvedRestaurantId);
      } else if (restoreRecipient) {
        const { id, created_at, ...rest } = restoreRecipient;
        await supabase.from("restaurant_payment_recipients").update(rest).eq("id", id);
      }
      if (testOrderPixId) {
        await supabase.from("payment_transactions").delete().eq("order_id", testOrderPixId);
        await supabase.from("orders").delete().eq("id", testOrderPixId);
      }
      if (testOrderCardId) {
        await supabase.from("payment_transactions").delete().eq("order_id", testOrderCardId);
        await supabase.from("orders").delete().eq("id", testOrderCardId);
      }
    } catch (cleanupErr) {
      console.error("[e2e cleanup error]", cleanupErr);
    }
  }
});