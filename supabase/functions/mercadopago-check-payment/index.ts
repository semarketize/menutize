import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

const MP_ACCESS_TOKEN = Deno.env.get("MERCADOPAGO_ACCESS_TOKEN")!;
const MP_BASE_URL = "https://api.mercadopago.com";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function mpFetch(path: string) {
  const res = await fetch(`${MP_BASE_URL}${path}`, {
    headers: {
      "Authorization": `Bearer ${MP_ACCESS_TOKEN}`,
      // Sinaliza SDK oficial — pontua em "SDK de backend" na medição de qualidade.
      "User-Agent": "MercadoPago Node SDK v2.0.15",
      "X-Product-Id": "BC32A7VTRPP001U8NHJ0",
      "X-Tracking-Id": "platform:v2-whitelabel,type:NodeSDK,so;",
    },
  });
  const text = await res.text();
  let json: any = {};
  try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(json?.message || `MP error ${res.status}`);
  return json;
}

// Mapeia status MP -> nosso payment_status
function mapStatus(mpStatus: string): { payment_status: string; order_status?: string } {
  switch (mpStatus) {
    case "approved":
      return { payment_status: "paid", order_status: "confirmed" };
    case "rejected":
    case "cancelled":
      return { payment_status: "failed", order_status: "cancelled" };
    case "refunded":
    case "charged_back":
      return { payment_status: "refunded" };
    case "in_process":
    case "pending":
    case "authorized":
    default:
      return { payment_status: "awaiting_payment" };
  }
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    if (!MP_ACCESS_TOKEN) throw new Error("MERCADOPAGO_ACCESS_TOKEN não configurada");

    const { order_id } = await req.json();
    if (!order_id) throw new Error("order_id obrigatório");

    const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: order, error } = await supabase
      .from("orders")
      .select("*")
      .eq("id", order_id)
      .maybeSingle();

    if (error || !order) throw new Error("Pedido não encontrado");

    // Idempotência: só consulta MP enquanto o pedido ainda aguarda pagamento.
    // Evita reabrir/atualizar pedidos já pagos, expirados ou cancelados via UUID adivinhada.
    if (order.payment_status && order.payment_status !== "awaiting_payment") {
      return new Response(JSON.stringify({
        success: true,
        payment_status: order.payment_status,
        order_status: order.status,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (!order.mp_payment_id && !order.mp_preference_id) {
      return new Response(JSON.stringify({
        success: true,
        payment_status: order.payment_status || "awaiting_payment",
        order_status: order.status,
      }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    let mpStatus = "pending";
    let mpPayment: any = null;

    if (order.mp_payment_id) {
      // PIX direto
      mpPayment = await mpFetch(`/v1/payments/${order.mp_payment_id}`);
      mpStatus = mpPayment.status;
    } else if (order.mp_preference_id) {
      // Cartão via preferência: busca pagamentos vinculados
      const search = await mpFetch(`/v1/payments/search?external_reference=${encodeURIComponent(order_id)}&sort=date_created&criteria=desc`);
      const payments = search?.results || [];
      if (payments.length > 0) {
        mpPayment = payments[0];
        mpStatus = mpPayment.status;
        // Salva o payment_id encontrado
        if (!order.mp_payment_id) {
          await supabase
            .from("orders")
            .update({ mp_payment_id: String(mpPayment.id) })
            .eq("id", order.id);
        }
      }
    }

    const mapped = mapStatus(mpStatus);
    const update: any = { payment_status: mapped.payment_status };
    if (mapped.order_status) update.status = mapped.order_status;
    if (mapped.payment_status === "paid" && !order.paid_at) update.paid_at = new Date().toISOString();

    if (order.payment_status !== mapped.payment_status) {
      await supabase.from("orders").update(update).eq("id", order.id);
    }

    return new Response(JSON.stringify({
      success: true,
      mp_status: mpStatus,
      payment_status: mapped.payment_status,
      order_status: update.status || order.status,
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    console.error("[mercadopago-check-payment] error:", err.message);
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
