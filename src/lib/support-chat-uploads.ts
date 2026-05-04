import { supabase } from "@/integrations/supabase/client";

const BUCKET = "support-chat-attachments";
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_PREFIXES = ["image/", "application/pdf"];

export interface SupportAttachment {
  url: string;
  type: string;
  name: string;
  size: number;
}

export function validateSupportAttachment(file: File): string | null {
  if (file.size > MAX_BYTES) return "Arquivo muito grande (máx 10 MB).";
  if (!ALLOWED_PREFIXES.some((p) => file.type.startsWith(p))) {
    return "Apenas imagens ou PDF são permitidos.";
  }
  return null;
}

export async function uploadSupportAttachment(
  sessionId: string,
  file: File
): Promise<SupportAttachment> {
  const err = validateSupportAttachment(file);
  if (err) throw new Error(err);

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${sessionId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) throw upErr;

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

  return {
    url: data.publicUrl,
    type: file.type,
    name: file.name,
    size: file.size,
  };
}