// Busca os message templates da WABA do restaurante e salva/atualiza no whatsapp_templates.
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

    const { restaurant_id } = await req.json();
    const admin = createClient(SUPABASE_URL, SERVICE_KEY);

    const { data: rest } = await admin.from("restaurants").select("owner_id").eq("id", restaurant_id).maybeSingle();
    if (!rest || rest.owner_id !== user.id) {
      return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: corsHeaders });
    }

    const { data: integ } = await admin.from("whatsapp_integrations")
      .select("waba_id,access_token").eq("restaurant_id", restaurant_id).maybeSingle();
    if (!integ) return new Response(JSON.stringify({ error: "not_connected" }), { status: 400, headers: corsHeaders });

    const url = `https://graph.facebook.com/${GRAPH}/${integ.waba_id}/message_templates?fields=name,status,category,language,components&limit=200`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${integ.access_token}` } });
    const json = await res.json();
    if (!res.ok) {
      await admin.from("whatsapp_integrations").update({ last_error: JSON.stringify(json) }).eq("restaurant_id", restaurant_id);
      return new Response(JSON.stringify({ error: "meta_error", details: json }), { status: 400, headers: corsHeaders });
    }

    const templates = json.data || [];
    let synced = 0;
    for (const t of templates) {
      const bodyComp = (t.components || []).find((c: any) => c.type === "BODY");
      const headerComp = (t.components || []).find((c: any) => c.type === "HEADER");
      const footerComp = (t.components || []).find((c: any) => c.type === "FOOTER");
      const buttonsComp = (t.components || []).find((c: any) => c.type === "BUTTONS");
      const bodyText = bodyComp?.text || "";
      // Extrai variáveis {{1}}, {{2}}…
      const vars: number[] = [];
      const re = /\{\{(\d+)\}\}/g;
      let m;
      while ((m = re.exec(bodyText)) !== null) vars.push(parseInt(m[1]));

      await admin.from("whatsapp_templates").upsert({
        restaurant_id,
        meta_template_id: t.id || null,
        name: t.name,
        language: t.language || "pt_BR",
        category: (t.category || "UTILITY").toLowerCase(),
        status: (t.status || "PENDING").toLowerCase(),
        body_text: bodyText,
        header_text: headerComp?.text || null,
        footer_text: footerComp?.text || null,
        buttons: buttonsComp?.buttons || null,
        variables: [...new Set(vars)].sort((a, b) => a - b),
        synced_at: new Date().toISOString(),
      }, { onConflict: "restaurant_id,name,language" });
      synced++;
    }

    await admin.from("whatsapp_integrations")
      .update({ last_synced_at: new Date().toISOString(), last_error: null })
      .eq("restaurant_id", restaurant_id);

    return new Response(JSON.stringify({ success: true, synced }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: corsHeaders });
  }
});
