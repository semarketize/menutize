import { supabase } from "@/integrations/supabase/client";

export type WhatsAppSendPayload = {
  restaurant_id: string;
  to_phone: string;
  customer_name?: string | null;
  message?: string;
  image_url?: string | null;
  caption?: string | null;
  message_type?: string;
  source_id?: string | null;
  order_id?: string | null;
  log_only?: boolean;
};

export class WhatsAppNotConnectedError extends Error {
  code = "not_connected" as const;
  constructor(message = "Conecte o WhatsApp antes de enviar mensagens.") {
    super(message);
    this.name = "WhatsAppNotConnectedError";
  }
}

export function isWhatsAppNotConnectedError(err: unknown): boolean {
  return err instanceof WhatsAppNotConnectedError
    || (typeof err === "object" && err !== null && (err as any).code === "not_connected");
}

export function getWhatsAppFunctionErrorMessage(data: any, fallback: string) {
  if (typeof data?.message === "string" && data.message.trim()) return data.message;
  if (typeof data?.details === "string" && data.details.trim()) return data.details;
  if (typeof data?.error_description === "string" && data.error_description.trim()) return data.error_description;
  if (typeof data?.error === "string" && data.error.trim()) return data.error;
  if (typeof data?.details?.message === "string" && data.details.message.trim()) return data.details.message;
  return fallback;
}

export async function invokeWhatsAppSend(payload: WhatsAppSendPayload) {
  const { data, error } = await supabase.functions.invoke("whatsapp-send", {
    body: payload,
  });

  // supabase-js puts the response body inside (error as any).context when it's a non-2xx.
  // Try to recover the JSON body so we can detect the "not_connected" sentinel and treat it
  // as an expected skip instead of a hard error.
  if (error) {
    let body: any = null;
    const ctx = (error as any)?.context;
    if (ctx && typeof ctx.json === "function") {
      try { body = await ctx.json(); } catch { body = null; }
    } else if (ctx && typeof ctx.text === "function") {
      try { body = JSON.parse(await ctx.text()); } catch { body = null; }
    }
    if (body?.error === "not_connected") {
      throw new WhatsAppNotConnectedError(getWhatsAppFunctionErrorMessage(body, "Conecte o WhatsApp antes de enviar mensagens."));
    }
    throw error;
  }
  if ((data as any)?.error === "not_connected") {
    throw new WhatsAppNotConnectedError(getWhatsAppFunctionErrorMessage(data, "Conecte o WhatsApp antes de enviar mensagens."));
  }
  if ((data as any)?.error) {
    throw new Error(getWhatsAppFunctionErrorMessage(data, "Não foi possível enviar a mensagem."));
  }

  return data as {
    success?: boolean;
    provider_message_id?: string | null;
    provider_status?: string;
    connected?: boolean;
  };
}