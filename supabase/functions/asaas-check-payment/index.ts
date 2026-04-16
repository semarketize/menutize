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

const PAID_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);
const FAILED_STATUSES = new Set(["REFUNDED", "REFUND_REQUESTED", "REFUND_IN_PROGRESS", "CHARGEBACK_REQUESTED", "CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL", "DUNNING_REQUESTED", "DUNNING_RECEIVED", "AWAITING_RISK_ANALYSIS"]);
const EXPIRED_STATUSES = new Set(["OVERDUE"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { order_id } = await req.json();
    if (!order_id) throw new Error("order_id obrigatório");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: order } = await supabase
      .from("orders")
      .select("id, asaas_payment_id, payment_status, total_amount")
      .eq("id", order_id)
      .maybeSingle();

    if (!order) throw new Error("Pedido não encontrado");

    // Já está finalizado, retorna direto
    if (order.payment_status === "paid" || order.payment_status === "refunded" || order.payment_status === "expired") {
      return new Response(JSON.stringify({
        order_id: order.id,
        payment_status: order.payment_status,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (!order.asaas_payment_id) {
      return new Response(JSON.stringify({
        order_id: order.id,
        payment_status: order.payment_status || "awaiting_payment",
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Consultar Asaas
    const res = await fetch(`${ASAAS_BASE_URL}/payments/${order.asaas_payment_id}`, {
      headers: { "access_token": ASAAS_API_KEY, "User-Agent": "Marketize/1.0" },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.errors?.[0]?.description || "Erro ao consultar Asaas");

    const asaasStatus: string = data.status;
    let newStatus: string | null = null;
    let newOrderStatus: string | null = null;
    let setPaidAt = false;

    if (PAID_STATUSES.has(asaasStatus)) {
      newStatus = "paid";
      newOrderStatus = "confirmed";
      setPaidAt = true;
    } else if (EXPIRED_STATUSES.has(asaasStatus)) {
      newStatus = "expired";
      newOrderStatus = "cancelled";
    } else if (FAILED_STATUSES.has(asaasStatus)) {
      newStatus = "refunded";
    }

    if (newStatus && newStatus !== order.payment_status) {
      const update: any = { payment_status: newStatus, updated_at: new Date().toISOString() };
      if (newOrderStatus) update.status = newOrderStatus;
      if (setPaidAt) update.paid_at = new Date().toISOString();
      await supabase.from("orders").update(update).eq("id", order.id);
    }

    return new Response(JSON.stringify({
      order_id: order.id,
      payment_status: newStatus || order.payment_status || "awaiting_payment",
      asaas_status: asaasStatus,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[asaas-check-payment] error:", err.message);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
