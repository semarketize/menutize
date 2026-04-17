// Envia uma mensagem template do restaurante para um cliente via WhatsApp Cloud API.
// Body: { restaurant_id, to_phone, template_name, language?, variables: string[], order_id? }
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const GRAPH = Deno.env.get("META_GRAPH_API_VERSION") || "v21.0";
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: corsHeaders });
    const userClient = createClient(SUPABASE_URL, ANON, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: corsHeaders });

    const body = await req.json();
    const { restaurant_id, to_phone, template_name } = body;
    const language = body.language || "pt_BR";
    const variables: string[] = body.variables || [];
    const order_id: string | null = body.order_id || null;

    if (!restaurant_id || !to_phone || !template_name) {
      return new Response(JSON.stringify({ error: "missing fields" }), { status: 400, headers: corsHeaders });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);
    const { data: integ } = await admin.from("whatsapp_integrations")
      .select("phone_number_id,access_token,restaurant_id")
      .eq("restaurant_id", restaurant_id).maybeSingle();
    if (!integ) return new Response(JSON.stringify({ error: "not_connected" }), { status: 400, headers: corsHeaders });

    // Normaliza telefone para formato internacional sem + (Meta requer só dígitos)
    const digits = String(to_phone).replace(/\D/g, "");
    const fullPhone = digits.startsWith("55") ? digits : `55${digits}`;

    const components = variables.length > 0 ? [{
      type: "body",
      parameters: variables.map((v) => ({ type: "text", text: String(v).slice(0, 1024) })),
    }] : [];

    const payload = {
      messaging_product: "whatsapp",
      to: fullPhone,
      type: "template",
      template: { name: template_name, language: { code: language }, components },
    };

    const res = await fetch(`https://graph.facebook.com/${GRAPH}/${integ.phone_number_id}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${integ.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();

    if (!res.ok) {
      await admin.from("whatsapp_messages_log").insert({
        restaurant_id, to_phone: fullPhone, template_name, payload,
        status: "failed", failed_at: new Date().toISOString(),
        error_code: json?.error?.code?.toString() || null,
        error_message: json?.error?.message || JSON.stringify(json),
        order_id,
      });
      return new Response(JSON.stringify({ error: "meta_error", details: json }), { status: 400, headers: corsHeaders });
    }

    const metaMessageId = json?.messages?.[0]?.id || null;
    await admin.from("whatsapp_messages_log").insert({
      restaurant_id, to_phone: fullPhone, template_name, payload,
      status: "sent", sent_at: new Date().toISOString(),
      meta_message_id: metaMessageId, order_id,
    });

    return new Response(JSON.stringify({ success: true, meta_message_id: metaMessageId }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: corsHeaders });
  }
});
