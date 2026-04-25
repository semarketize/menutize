import { createClient } from "https://esm.sh/@supabase/supabase-js@2.58.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

/**
 * Variáveis disponíveis por trigger. O modelo só pode usar essas no template.
 */
const VARIABLES_BY_TRIGGER: Record<string, string[]> = {
  post_order: [
    "{nome}", "{numero_pedido}", "{nome_restaurante}", "{itens_pedido}",
    "{valor_total}", "{endereco_entrega}", "{tempo_estimado}", "{link_rastreamento}",
  ],
  status_update: [
    "{nome}", "{numero_pedido}", "{status_pedido}", "{valor_total}",
    "{endereco_entrega}", "{tempo_estimado}", "{link_rastreamento}",
  ],
  pix_generated: [
    "{nome}", "{numero_pedido}", "{nome_restaurante}", "{valor_total}",
    "{validade_pix}", "{codigo_pix}", "{link_pagamento}",
  ],
  card_declined: [
    "{nome}", "{numero_pedido}", "{valor_total}", "{motivo_recusa}", "{link_pagamento}",
  ],
  abandoned_cart: [
    "{nome}", "{nome_restaurante}", "{link_pagamento}",
  ],
  inactive_days: [
    "{nome}", "{nome_restaurante}", "{dias_ausente}", "{ultimo_produto}",
  ],
  vip_inactive: [
    "{nome}", "{nome_restaurante}", "{dias_ausente}", "{ticket_medio}",
  ],
  anniversary: [
    "{nome}", "{nome_restaurante}", "{total_pedidos}",
  ],
  frequency_drop: [
    "{nome}", "{nome_restaurante}",
  ],
  post_first_order: [
    "{nome}", "{nome_restaurante}",
  ],
};

const TRIGGER_DESCRIPTIONS: Record<string, string> = {
  post_order: "envio logo após o cliente confirmar um pedido",
  status_update: "atualização do status do pedido (confirmado, preparando, etc.)",
  pix_generated: "envio quando o QR Code do PIX é gerado, antes do pagamento",
  card_declined: "envio quando a operadora recusa o pagamento com cartão",
  abandoned_cart: "envio para clientes que adicionaram itens mas não concluíram",
  inactive_days: "reativação de clientes inativos há vários dias",
  vip_inactive: "reativação de clientes VIP inativos",
  anniversary: "comemoração do aniversário do cliente com o restaurante",
  frequency_drop: "cliente que reduziu a frequência de pedidos",
  post_first_order: "boas-vindas após o primeiro pedido",
};

type Mode = "briefing" | "generate";

type RequestBody = {
  mode: Mode;
  trigger_type: string;
  /** Tom desejado: amigavel | direto | premium | divertido */
  tone?: string;
  /** Briefing já respondido pelo usuário (modo generate) */
  briefing?: { question: string; answer: string }[];
  /** Contexto livre fornecido pelo restaurante (nome, especialidade, etc.) */
  restaurant_context?: string;
};

async function callLovableAI(messages: any[], opts?: { json?: boolean }) {
  const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages,
      ...(opts?.json ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (resp.status === 429) {
    throw new Error("Limite de uso da IA atingido. Aguarde alguns instantes.");
  }
  if (resp.status === 402) {
    throw new Error("Créditos da IA esgotados. Adicione créditos em Settings → Workspace → Usage.");
  }
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Falha na IA (${resp.status}): ${txt.slice(0, 200)}`);
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content || "";
  return content as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!LOVABLE_API_KEY) {
      return new Response(
        JSON.stringify({ error: "LOVABLE_API_KEY não configurada." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Auth check (verify_jwt = true por padrão; aqui validamos manualmente para ter o user).
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = (await req.json()) as RequestBody;
    const trigger = body.trigger_type;
    const allowedVars = VARIABLES_BY_TRIGGER[trigger] || [];
    const triggerDesc = TRIGGER_DESCRIPTIONS[trigger] || trigger;

    if (!trigger) {
      return new Response(JSON.stringify({ error: "trigger_type é obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // MODO BRIEFING — IA faz 2-3 perguntas para entender o cenário
    // ============================================================
    if (body.mode === "briefing") {
      const sys = `Você é um especialista em copywriting de WhatsApp para restaurantes brasileiros.
Sua tarefa: fazer um BREVE briefing (no máximo 3 perguntas curtas) ANTES de gerar o template.

Contexto do gatilho: "${trigger}" (${triggerDesc}).
Tom inicial sugerido pelo usuário: ${body.tone || "amigável"}.

Retorne UM JSON com a estrutura:
{
  "intro": "frase curta de 1 linha contextualizando",
  "questions": [
    { "id": "tom", "label": "Como quer o tom?", "options": ["Amigável", "Direto", "Premium", "Divertido"] },
    { "id": "diferencial", "label": "Algum diferencial do restaurante?", "placeholder": "Ex: massas frescas, mais de 10 anos..." },
    { "id": "cta", "label": "Quer alguma chamada extra?", "placeholder": "Ex: pedir avaliação, lembrar do delivery" }
  ]
}

Regras:
- Máximo 3 perguntas, mínimo 2.
- Cada pergunta tem "id", "label" e OU "options" (array de strings) OU "placeholder" (string).
- NUNCA pergunte sobre variáveis técnicas — você já sabe quais usar.
- Adapte as perguntas ao trigger. Para "card_declined" foque em empatia; para "pix_generated" foque em urgência/instruções.`;

      const content = await callLovableAI(
        [
          { role: "system", content: sys },
          { role: "user", content: `Gere o briefing para o gatilho: ${trigger}.` },
        ],
        { json: true },
      );

      let parsed: any = {};
      try { parsed = JSON.parse(content); } catch {
        parsed = { intro: "Vamos personalizar sua mensagem", questions: [] };
      }

      return new Response(JSON.stringify({ briefing: parsed }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ============================================================
    // MODO GENERATE — Gera o template final usando o briefing
    // ============================================================
    if (body.mode === "generate") {
      const briefingText = (body.briefing || [])
        .map((b) => `- ${b.question}: ${b.answer || "(sem resposta)"}`)
        .join("\n");

      const varsList = allowedVars.join(", ");

      const sys = `Você escreve mensagens de WhatsApp para restaurantes brasileiros — texto curto, com emojis pontuais, formatação WhatsApp (*negrito*, _itálico_).

REGRAS RÍGIDAS:
1. Use APENAS estas variáveis (entre chaves), NUNCA invente outras: ${varsList}.
2. NÃO use "{nome do restaurante}", "{cliente}" ou qualquer variável fora da lista acima.
3. Máximo 6 linhas. Sem rodapés genéricos do tipo "Equipe X".
4. Tom natural brasileiro, sem clichês corporativos.
5. Inclua o link de rastreamento/pagamento quando a variável existir.
6. Retorne APENAS o texto do template, SEM aspas, SEM explicação, SEM markdown ao redor.

Contexto do gatilho: "${trigger}" (${triggerDesc}).
${body.restaurant_context ? `Contexto do restaurante: ${body.restaurant_context}` : ""}

Briefing respondido pelo usuário:
${briefingText || "(sem briefing — use sensibilidade default)"}`;

      const content = await callLovableAI([
        { role: "system", content: sys },
        { role: "user", content: `Gere o template agora.` },
      ]);

      // Limpa cercas de código se a IA tiver incluído.
      const cleaned = content
        .replace(/^```[a-z]*\n?/i, "")
        .replace(/\n?```\s*$/i, "")
        .trim();

      // Valida variáveis usadas — se inventou alguma fora da lista, avisa.
      const used = Array.from(cleaned.matchAll(/\{([a-z_]+)\}/g)).map((m) => `{${m[1]}}`);
      const invalid = used.filter((v) => !allowedVars.includes(v));

      return new Response(
        JSON.stringify({
          template: cleaned,
          variables_used: Array.from(new Set(used)),
          warnings: invalid.length > 0
            ? [`A IA gerou variáveis não suportadas: ${invalid.join(", ")} — revise antes de salvar.`]
            : [],
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ error: "mode inválido — use 'briefing' ou 'generate'" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    console.error("[generate-whatsapp-template]", err);
    return new Response(JSON.stringify({ error: err?.message || "Erro inesperado" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});