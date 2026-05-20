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
  const response = await fetch(`https://api.pagar.me/core/v5${path}`, {
    headers: {
      accept: "application/json",
      authorization: authHeader(),
    },
  });

  const text = await response.text();
  const json = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(json?.message || json?.errors?.[0]?.message || `Pagar.me ${response.status}`);
  }
  return json;
}

function mapStatus(status?: string | null) {
  const normalized = String(status || "").toLowerCase();
  if (["paid", "captured", "success"].includes(normalized)) return { payment_status: "paid", order_status: "confirmed", field: "paid_at" };
  if (["failed", "declined", "refused", "canceled", "cancelled"].includes(normalized)) return { payment_status: "failed", order_status: "cancelled", field: "payment_failed_at" };
  if (["refunded", "chargedback", "chargeback"].includes(normalized)) return { payment_status: "refunded", field: "payment_refunded_at" };
  if (["waiting_payment", "pending", "processing", "generated"].includes(normalized)) return { payment_status: "awaiting_payment" };
  return { payment_status: "awaiting_payment" };
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { order_id } = await req.json();
    if (!order_id) throw new Error("order_id obrigatório");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: order, error } = await supabase
      .from("orders")
      .select("*")
      .eq("id", order_id)
      .maybeSingle();

    if (error || !order) throw new Error("Pedido não encontrado");

    // Authorization: super_admin or restaurant owner
    const { data: isSuper } = await supabase.rpc("has_role", {
      _user_id: userData.user.id,
      _role: "super_admin",
    });
    if (!isSuper) {
      const { data: rest } = await supabase
        .from("restaurants")
        .select("owner_id")
        .eq("id", order.restaurant_id)
        .maybeSingle();
      if (!rest || rest.owner_id !== userData.user.id) {
        return new Response(JSON.stringify({ error: "forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Idempotência: só consulta o gateway enquanto o pedido ainda aguarda pagamento.
    if (order.payment_status && order.payment_status !== "awaiting_payment") {
      return new Response(JSON.stringify({
        success: true,
        payment_status: order.payment_status,
        order_status: order.status,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (!order.payment_external_checkout_id) {
      return new Response(JSON.stringify({ success: true, payment_status: order.payment_status }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const pagarmeOrder = await pagarmeFetch(`/orders/${order.payment_external_checkout_id}`);
    const charge = pagarmeOrder?.charges?.[0] || null;
    const transaction = charge?.last_transaction || null;
    const providerStatus = transaction?.status || charge?.status || pagarmeOrder?.status || null;
    const mapped = mapStatus(providerStatus);

    const update: Record<string, unknown> = {
      payment_status: mapped.payment_status,
      payment_gateway_provider: "pagarme",
      payment_details: {
        ...((order.payment_details as Record<string, unknown> | null) ?? {}),
        provider_status: providerStatus,
        qr_code_url: transaction?.qr_code_url || (order.payment_details as any)?.qr_code_url || null,
      },
      payment_external_charge_id: charge?.id || order.payment_external_charge_id,
      payment_external_pix_id: transaction?.id || order.payment_external_pix_id,
    };

    if (mapped.order_status && mapped.payment_status !== "awaiting_payment") update.status = mapped.order_status;
    if (mapped.field && !order[mapped.field]) update[mapped.field] = new Date().toISOString();

    if (transaction?.expires_at) update.payment_expires_at = transaction.expires_at;
    if (transaction?.qr_code) update.payment_qr_code = transaction.qr_code;
    if (transaction?.qr_code_url) update.payment_qr_code_image = transaction.qr_code_url;

    await supabase.from("orders").update(update).eq("id", order.id);

    // Sincroniza payment_transactions
    const txStatus =
      mapped.payment_status === "paid"
        ? "paid"
        : mapped.payment_status === "failed"
          ? "failed"
          : mapped.payment_status === "refunded"
            ? "refunded"
            : "pending";
    const nowIso = new Date().toISOString();
    const txUpdate: Record<string, unknown> = {
      transaction_status: txStatus,
      external_charge_id: charge?.id || order.payment_external_charge_id,
      external_pix_id: transaction?.id || order.payment_external_pix_id,
      transaction_metadata: {
        provider_status: providerStatus,
        last_checked_at: nowIso,
      },
    };
    if (txStatus === "paid") txUpdate.paid_at = nowIso;
    if (txStatus === "failed") txUpdate.failed_at = nowIso;
    if (txStatus === "refunded") txUpdate.refunded_at = nowIso;

    await supabase
      .from("payment_transactions")
      .update(txUpdate)
      .eq("order_id", order.id)
      .eq("provider", "pagarme");

    return new Response(JSON.stringify({
      success: true,
      provider_status: providerStatus,
      payment_status: mapped.payment_status,
      order_status: (update.status as string | undefined) || order.status,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error: any) {
    console.error("[pagarme-check-payment]", error);
    return new Response(JSON.stringify({ success: false, error: error.message || "Erro ao consultar pagamento" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});