import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { Zip, ZipPassThrough, strToU8 } from "https://esm.sh/fflate@0.8.2";
import { getCorsHeaders, corsPreflight } from "../_shared/cors.ts";

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(v) || 0
  );

function buildDossie(order: any, tx: any | null, evidences: any[]): string {
  const lines: string[] = [];
  lines.push("===========================================================");
  lines.push("DOSSIÊ DE CONTESTAÇÃO / CHARGEBACK");
  lines.push("===========================================================");
  lines.push(`Gerado em: ${new Date().toISOString()}`);
  lines.push("");
  lines.push("--- PEDIDO ---");
  lines.push(`ID interno: ${order.id}`);
  lines.push(`Número: #${order.order_number}`);
  lines.push(`Status: ${order.status}`);
  lines.push(`Tipo: ${order.order_type}`);
  lines.push(`Criado em: ${order.created_at}`);
  lines.push(`Atualizado em: ${order.updated_at}`);
  lines.push("");
  lines.push("--- CLIENTE ---");
  lines.push(`Nome: ${order.customer_name || "-"}`);
  lines.push(`Telefone: ${order.customer_phone || "-"}`);
  lines.push(`CPF: ${order.customer_cpf || "-"}`);
  if (order.delivery_address) {
    lines.push(`Endereço: ${order.delivery_address}`);
    lines.push(`Bairro: ${order.delivery_neighborhood || "-"}`);
    lines.push(`CEP: ${order.delivery_cep || "-"}`);
  }
  lines.push("");
  lines.push("--- VALORES ---");
  lines.push(`Subtotal: ${fmtBRL(Number(order.subtotal))}`);
  lines.push(`Taxa entrega: ${fmtBRL(Number(order.delivery_fee || 0))}`);
  lines.push(`Total: ${fmtBRL(Number(order.total_amount))}`);
  lines.push("");
  lines.push("--- ITENS ---");
  const items = Array.isArray(order.items) ? order.items : [];
  items.forEach((it: any, i: number) => {
    lines.push(
      `${i + 1}. ${it.quantity}x ${it.name} — ${fmtBRL(
        Number(it.price) * Number(it.quantity)
      )}`
    );
  });
  lines.push("");
  lines.push("--- PAGAMENTO ---");
  lines.push(`Método: ${order.payment_method || "-"}`);
  lines.push(`Provedor: ${order.payment_gateway_provider || "-"}`);
  lines.push(`Status: ${order.payment_status || "-"}`);
  lines.push(`Pago em: ${order.paid_at || "-"}`);
  if (tx) {
    lines.push("");
    lines.push("--- TRANSAÇÃO PAGAR.ME ---");
    lines.push(`Charge ID: ${tx.external_charge_id || "-"}`);
    lines.push(`Payment ID: ${tx.external_payment_id || "-"}`);
    lines.push(`PIX ID: ${tx.external_pix_id || "-"}`);
    lines.push(`Bruto: ${fmtBRL(Number(tx.amount_gross))}`);
    lines.push(`Líquido lojista: ${fmtBRL(Number(tx.amount_net))}`);
    lines.push(`Taxa gateway: ${fmtBRL(Number(tx.gateway_fee_amount))}`);
    lines.push(`Taxa plataforma: ${fmtBRL(Number(tx.platform_fee_amount))}`);
  }
  lines.push("");
  lines.push("--- EVIDÊNCIAS ANEXADAS ---");
  if (evidences.length === 0) {
    lines.push("(nenhuma)");
  } else {
    evidences.forEach((e, i) => {
      lines.push(
        `${i + 1}. [${e.evidence_type}] ${e.file_name} (${e.file_size} bytes)`
      );
      if (e.description) lines.push(`   ↳ ${e.description}`);
    });
  }
  lines.push("");
  lines.push("===========================================================");
  lines.push("Use este dossiê em conjunto com os arquivos anexos para");
  lines.push("contestar a operação junto à Pagar.me / banco emissor.");
  lines.push("Prazo padrão de contestação: 7 dias corridos.");
  lines.push("===========================================================");
  return lines.join("\n");
}

function zipFiles(
  entries: Array<{ name: string; data: Uint8Array }>
): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    const zip = new Zip((err, data, final) => {
      if (err) return reject(err);
      if (data) chunks.push(data);
      if (final) {
        let total = 0;
        for (const c of chunks) total += c.length;
        const out = new Uint8Array(total);
        let off = 0;
        for (const c of chunks) {
          out.set(c, off);
          off += c.length;
        }
        resolve(out);
      }
    });
    for (const f of entries) {
      const stream = new ZipPassThrough(f.name);
      zip.add(stream);
      stream.push(f.data, true);
    }
    zip.end();
  });
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Cliente com JWT do usuário (valida sessão e RLS)
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Sessão inválida" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const raw = await req.json().catch(() => ({}));
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const orderId = typeof raw?.order_id === "string" ? raw.order_id.trim() : "";
    if (!orderId || !UUID_RE.test(orderId)) {
      return new Response(JSON.stringify({ error: "order_id inválido" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Carrega pedido respeitando RLS (userClient)
    const { data: order, error: orderErr } = await userClient
      .from("orders")
      .select("*")
      .eq("id", orderId)
      .maybeSingle();
    if (orderErr || !order) {
      return new Response(
        JSON.stringify({ error: "Pedido não encontrado ou sem acesso" }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    const { data: tx } = await userClient
      .from("payment_transactions")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const { data: evidences, error: evErr } = await userClient
      .from("chargeback_evidences")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });
    if (evErr) throw evErr;

    // Service role para baixar arquivos do bucket privado
    const adminClient = createClient(supabaseUrl, serviceKey);

    const zipEntries: Array<{ name: string; data: Uint8Array }> = [];
    zipEntries.push({
      name: "dossie.txt",
      data: strToU8(buildDossie(order, tx, evidences || [])),
    });

    for (const ev of evidences || []) {
      const { data: blob, error: dlErr } = await adminClient.storage
        .from("chargeback-evidences")
        .download(ev.file_path);
      if (dlErr || !blob) continue;
      const buf = new Uint8Array(await blob.arrayBuffer());
      const safeName = ev.file_name.replace(/[\/\\]/g, "_");
      zipEntries.push({ name: `evidencias/${ev.id}_${safeName}`, data: buf });
    }

    const zipped = await zipFiles(zipEntries);

    return new Response(zipped, {
      status: 200,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="contestacao-pedido-${order.order_number}.zip"`,
      },
    });
  } catch (err) {
    console.error("[chargeback-export] error", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message || "Erro interno" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});