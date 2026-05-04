import { useState } from "react";
import { LifeBuoy, MessageSquareHeart, HelpCircle, MessageCircle, X } from "lucide-react";
import { SupportTicketDialog } from "./SupportTicketDialog";
import { SupportChatWidget } from "./SupportChatWidget";
import { FeedbackDialog } from "./FeedbackDialog";
import { cn } from "@/lib/utils";

export function SupportFAB() {
  const [open, setOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <>
      <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-2">
        {open && (
          <div className="flex flex-col gap-2 animate-in fade-in zoom-in-95">
            <button
              onClick={() => {
                setChatOpen(true);
                setOpen(false);
              }}
              className="flex items-center gap-2 rounded-full bg-card border border-border shadow-lg px-4 py-2.5 text-sm font-medium hover:bg-accent transition-colors"
            >
              <MessageCircle className="h-4 w-4 text-primary" />
              Chat ao vivo
            </button>
            <button
              onClick={() => {
                setTicketOpen(true);
                setOpen(false);
              }}
              className="flex items-center gap-2 rounded-full bg-card border border-border shadow-lg px-4 py-2.5 text-sm font-medium hover:bg-accent transition-colors"
            >
              <HelpCircle className="h-4 w-4 text-primary" />
              Abrir ticket
            </button>
            <button
              onClick={() => {
                setFeedbackOpen(true);
                setOpen(false);
              }}
              className="flex items-center gap-2 rounded-full bg-card border border-border shadow-lg px-4 py-2.5 text-sm font-medium hover:bg-accent transition-colors"
            >
              <MessageSquareHeart className="h-4 w-4 text-primary" />
              Enviar feedback / sugestão
            </button>
          </div>
        )}

        <button
          onClick={() => setOpen((v) => !v)}
          aria-label="Suporte e feedback"
          className={cn(
            "h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center transition-all hover:scale-105",
          )}
        >
          {open ? <X className="h-5 w-5" /> : <LifeBuoy className="h-5 w-5" />}
        </button>
      </div>

      <SupportChatWidget open={chatOpen} onOpenChange={setChatOpen} />
      <SupportTicketDialog open={ticketOpen} onOpenChange={setTicketOpen} />
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </>
  );
}