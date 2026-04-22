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

  if (error) throw error;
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

export async function invokeWhatsAppOrderNotify(payload: {
  restaurant_id: string;
  order_id: string;
  trigger_type: "post_order" | "status_update";
}) {
  const { data, error } = await supabase.functions.invoke("whatsapp-order-notify", {
    body: payload,
  });

  if (error) throw error;
  if ((data as any)?.error) {
    throw new Error(getWhatsAppFunctionErrorMessage(data, "Não foi possível enviar a notificação do pedido."));
  }

  return data as {
    success?: boolean;
    skipped?: boolean;
    reason?: string;
    provider_status?: string;
  };
}