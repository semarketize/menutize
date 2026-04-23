import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PAGARME_SECRET_KEY = Deno.env.get("PAGARME_SECRET_KEY")!;

function authHeader() { return `Basic ${btoa(`${PAGARME_SECRET_KEY}:`)}`; }

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const authHdr = req.headers.get("Authorization");
    if (!authHdr?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: authHdr } } });
    const token = authHdr.replace("Bearer ", "");
    const { data: claims } = await userClient.auth.getClaims(token);
    if (!claims?.claims?.sub) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const userId = claims.claims.sub;

    const { restaurant_id, document_id } = await req.json();
    if (!restaurant_id || !document_id) {
      return new Response(JSON.stringify({ error: "restaurant_id e document_id obrigatórios" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: restaurant } = await admin.from("restaurants").select("owner_id").eq("id", restaurant_id).maybeSingle();
    if (!restaurant || restaurant.owner_id !== userId) {
      return new Response(JSON.stringify({ error: "Sem permissão" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: doc } = await admin.from("restaurant_payment_documents").select("*").eq("id", document_id).maybeSingle();
    if (!doc || doc.restaurant_id !== restaurant_id) {
      return new Response(JSON.stringify({ error: "Documento não encontrado" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: recipient } = await admin.from("restaurant_payment_recipients").select("external_recipient_id").eq("restaurant_id", restaurant_id).maybeSingle();
    if (!recipient?.external_recipient_id) {
      return new Response(JSON.stringify({ error: "Cadastre primeiro o recebedor." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // Generate KYC link from Pagar.me (recipient must request a kyc_link to upload docs)
    const res = await fetch(`https://api.pagar.me/core/v5/recipients/${recipient.external_recipient_id}/kyc_links`, {
      method: "POST",
      headers: { accept: "application/json", authorization: authHeader(), "content-type": "application/json" },
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) {
      await admin.from("restaurant_payment_documents").update({
        status: "rejected",
        rejection_reason: json?.message || `Pagar.me ${res.status}`,
        reviewed_at: new Date().toISOString(),
      }).eq("id", document_id);
      return new Response(JSON.stringify({ success: false, error: json?.message || "Falha ao gerar link KYC" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    await admin.from("restaurant_payment_documents").update({
      provider_document_id: json?.id || null,
      status: "submitted",
      submitted_at: new Date().toISOString(),
      metadata: { ...((doc.metadata as Record<string, unknown> | null) ?? {}), kyc_link: json?.url || null },
    }).eq("id", document_id);

    return new Response(JSON.stringify({ success: true, kyc_link: json?.url || null }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("[pagarme-upload-document] error", e);
    return new Response(JSON.stringify({ success: false, error: e?.message || "Erro inesperado" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});