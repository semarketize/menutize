import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, asaas-access-token",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const WEBHOOK_TOKEN = Deno.env.get("ASAAS_WEBHOOK_TOKEN") || ""; // opcional

// Mapeia eventos Asaas → status interno
function eventToStatus(event: string): { paymentStatus?: string; orderStatus?: string; setPaidAt?: boolean } {
  switch (event) {
    case "PAYMENT_CONFIRMED":
    case "PAYMENT_RECEIVED":
    case "PAYMENT_RECEIVED_IN_CASH":
      return { paymentStatus: "paid", orderStatus: "confirmed", setPaidAt: true };
    case "PAYMENT_OVERDUE":
      return { paymentStatus: "expired", orderStatus: "cancelled" };
    case "PAYMENT_DELETED":
    case "PAYMENT_CHARGEBACK_REQUESTED":
    case "PAYMENT_CHARGEBACK_DISPUTE":
    case "PAYMENT_REFUNDED":
    case "PAYMENT_REFUND_IN_PROGRESS":
      return { paymentStatus: "refunded", orderStatus: "cancelled" };
    case "PAYMENT_REPROVED_BY_RISK_ANALYSIS":
      return { paymentStatus: "failed" };
    default:
      return {};
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    // Validação opcional de token
    if (WEBHOOK_TOKEN) {
      const sent = req.headers.get("asaas-access-token") || "";
      if (sent !== WEBHOOK_TOKEN) {
        console.warn("[asaas-webhook] token inválido");
        return new Response(JSON.stringify({ error: "unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const payload = await req.json();
    const event: string = payload.event;
    const payment = payload.payment || {};
    const asaasPaymentId: string = payment.id;
    const externalReference: string | undefined = payment.externalReference;

    console.log(`[asaas-webhook] event=${event} payment=${asaasPaymentId}`);

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

    // Localizar pedido por asaas_payment_id ou externalReference
    let order: any = null;
    if (asaasPaymentId) {
      const { data } = await supabase
        .from("orders")
        .select("id, restaurant_id, payment_status, status")
        .eq("asaas_payment_id", asaasPaymentId)
        .maybeSingle();
      order = data;
    }
    if (!order && externalReference) {
      const { data } = await supabase
        .from("orders")
        .select("id, restaurant_id, payment_status, status")
        .eq("id", externalReference)
        .maybeSingle();
      order = data;
    }

    // Log do webhook (auditoria)
    await supabase.from("payment_webhooks_log").insert({
      restaurant_id: order?.restaurant_id || null,
      order_id: order?.id || null,
      asaas_payment_id: asaasPaymentId || null,
      event: event || "unknown",
      payload,
      processed: !!order,
      error_message: !order ? "Pedido não encontrado" : null,
    });

    if (!order) {
      // Retorna 200 para não causar reenvio infinito
      return new Response(JSON.stringify({ received: true, found: false }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const mapping = eventToStatus(event);
    if (!mapping.paymentStatus) {
      return new Response(JSON.stringify({ received: true, ignored: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Idempotência: não sobrescrever 'paid' por outro paid
    if (order.payment_status === "paid" && mapping.paymentStatus === "paid") {
      return new Response(JSON.stringify({ received: true, duplicate: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const update: any = {
      payment_status: mapping.paymentStatus,
      updated_at: new Date().toISOString(),
    };
    if (mapping.orderStatus) update.status = mapping.orderStatus;
    if (mapping.setPaidAt) update.paid_at = new Date().toISOString();

    const { error: updErr } = await supabase
      .from("orders")
      .update(update)
      .eq("id", order.id);

    if (updErr) throw new Error(updErr.message);

    return new Response(JSON.stringify({ received: true, updated: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("[asaas-webhook] error:", err.message);
    // Retorna 200 mesmo em erro para evitar tempestade de retries
    return new Response(JSON.stringify({ received: true, error: err.message }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
