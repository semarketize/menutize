/**
 * audit.ts — helper para gravar entradas no `public.audit_log` a partir das
 * edge functions. Usa service role (a tabela é só insert via service role) e
 * NUNCA propaga erros: auditoria não pode quebrar o fluxo principal.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

export type AuditEntry = {
  actor_user_id?: string | null;
  actor_role?: string | null;
  restaurant_id?: string | null;
  action: string;
  target_type?: string | null;
  target_id?: string | null;
  metadata?: Record<string, unknown>;
};

function admin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
}

export async function writeAudit(req: Request, entry: AuditEntry): Promise<void> {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("cf-connecting-ip") ||
      null;
    const userAgent = req.headers.get("user-agent") || null;
    await admin().from("audit_log").insert({
      actor_user_id: entry.actor_user_id ?? null,
      actor_role: entry.actor_role ?? null,
      restaurant_id: entry.restaurant_id ?? null,
      action: entry.action,
      target_type: entry.target_type ?? null,
      target_id: entry.target_id ?? null,
      metadata: entry.metadata ?? {},
      ip,
      user_agent: userAgent,
    });
  } catch (err) {
    console.error("[audit] failed to write entry:", err);
  }
}