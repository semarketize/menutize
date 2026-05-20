/**
 * cors.ts — helper central de CORS para todas as edge functions.
 *
 * Browsers só executam respostas cujo `Access-Control-Allow-Origin` bate com
 * o `Origin` enviado. Quando a origin não é permitida, omitimos o header e o
 * browser bloqueia automaticamente. Requisições server-to-server (webhooks de
 * gateway, crons) não dependem de CORS, então também passam por este helper
 * sem prejuízo.
 */

const STATIC_ALLOWED = new Set<string>([
  "https://tasty-tables-now.lovable.app",
  "https://menutize.minhavitrinedigital.com.br",
  "https://id-preview--eab559af-5ddf-4543-8a8b-a71efa7ffff0.lovable.app",
  "http://localhost:8080",
  "http://localhost:5173",
  "http://localhost:3000",
]);

// Previews dinâmicos do Lovable e domínios *.lovable.app / *.lovableproject.com.
const ALLOWED_HOST_REGEXES: RegExp[] = [
  /^https:\/\/[a-z0-9-]+\.lovable\.app$/i,
  /^https:\/\/[a-z0-9-]+\.lovableproject\.com$/i,
  /^https:\/\/[a-z0-9-]+\.sandbox\.lovable\.dev$/i,
];

const BASE_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin",
};

export function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  if (STATIC_ALLOWED.has(origin)) return true;
  return ALLOWED_HOST_REGEXES.some((rx) => rx.test(origin));
}

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin");
  const headers: Record<string, string> = { ...BASE_HEADERS };
  if (isOriginAllowed(origin)) {
    headers["Access-Control-Allow-Origin"] = origin as string;
    headers["Access-Control-Allow-Credentials"] = "true";
  }
  return headers;
}

/** Atalho para responder o preflight OPTIONS. */
export function corsPreflight(req: Request): Response {
  return new Response(null, { status: 204, headers: getCorsHeaders(req) });
}

/**
 * Headers de CORS abertos (`*`) para endpoints públicos server-to-server
 * (webhooks de gateways de pagamento, WhatsApp Cloud API, Z-API, etc.).
 * Esses endpoints não são chamados por browsers, então CORS não é um vetor
 * de proteção — manter `*` evita falsos negativos caso o provedor faça
 * algum probe HEAD/OPTIONS de um host inesperado.
 */
const WEBHOOK_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-hub-signature-256, x-signature, x-request-id",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

export function getWebhookCorsHeaders(): Record<string, string> {
  return { ...WEBHOOK_HEADERS };
}

export function webhookCorsPreflight(): Response {
  return new Response(null, { status: 204, headers: getWebhookCorsHeaders() });
}

/** Backwards-compat: alguns chamadores ainda esperam um objeto estático. */
export const corsHeaders: Record<string, string> = {
  ...BASE_HEADERS,
};