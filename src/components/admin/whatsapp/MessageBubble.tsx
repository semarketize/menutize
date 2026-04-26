import { Check, CheckCheck, AlertCircle, Megaphone, Zap, Ticket, MessageCircle } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

const typeIcons: Record<string, any> = {
  campaign: Megaphone,
  automation: Zap,
  coupon: Ticket,
  manual: MessageCircle,
  reply: MessageCircle,
  whatsapp: MessageCircle,
  order_status: Zap,
};

const typeLabels: Record<string, string> = {
  campaign: "Campanha",
  automation: "Automação",
  coupon: "Cupom",
  manual: "Manual",
  reply: "Resposta",
  whatsapp: "WhatsApp",
  order_status: "Status do pedido",
};

export interface MessageBubbleData {
  id: string;
  direction: "inbound" | "outbound" | string;
  message_text: string;
  message_type: string;
  status: string;
  created_at: string;
  // Optional delivery indicators sourced from whatsapp_messages_log
  delivered_at?: string | null;
  read_at?: string | null;
  failed_at?: string | null;
  error_message?: string | null;
}

function DeliveryIndicator({ status, delivered_at, read_at, failed_at, error_message }: Pick<MessageBubbleData, "status" | "delivered_at" | "read_at" | "failed_at" | "error_message">) {
  if (status === "failed" || failed_at) {
    return (
      <span title={error_message || "Falha no envio"} className="inline-flex items-center text-destructive">
        <AlertCircle className="h-3 w-3" />
      </span>
    );
  }
  if (status === "read" || read_at) {
    return <CheckCheck className="h-3.5 w-3.5 text-sky-400" />;
  }
  if (status === "delivered" || delivered_at) {
    return <CheckCheck className="h-3.5 w-3.5 opacity-70" />;
  }
  if (status === "sent" || status === "queued") {
    return <Check className="h-3.5 w-3.5 opacity-70" />;
  }
  return null;
}

export function MessageBubble({ message }: { message: MessageBubbleData }) {
  const isOutbound = message.direction === "outbound";
  const TypeIcon = typeIcons[message.message_type] || MessageCircle;
  const typeLabel = typeLabels[message.message_type] || message.message_type;

  return (
    <div className={cn("flex", isOutbound ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[78%] rounded-2xl px-4 py-2.5 shadow-sm",
          isOutbound
            ? "bg-primary text-primary-foreground rounded-br-md"
            : "bg-muted text-foreground rounded-bl-md",
        )}
      >
        <p className="text-sm whitespace-pre-wrap leading-relaxed">{message.message_text}</p>
        <div
          className={cn(
            "mt-1 flex items-center gap-1.5",
            isOutbound ? "justify-end" : "justify-start",
          )}
        >
          <TypeIcon
            className={cn(
              "h-3 w-3",
              isOutbound ? "text-primary-foreground/60" : "text-muted-foreground",
            )}
          />
          <span
            className={cn(
              "text-[10px]",
              isOutbound ? "text-primary-foreground/70" : "text-muted-foreground",
            )}
          >
            {typeLabel} · {format(new Date(message.created_at), "HH:mm")}
          </span>
          {isOutbound && (
            <DeliveryIndicator
              status={message.status}
              delivered_at={message.delivered_at}
              read_at={message.read_at}
              failed_at={message.failed_at}
              error_message={message.error_message}
            />
          )}
        </div>
      </div>
    </div>
  );
}