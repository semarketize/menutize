import { useState } from "react";
import { LifeBuoy, MessageSquareHeart } from "lucide-react";
import { SupportChatWidget } from "./SupportChatWidget";
import { FeedbackDialog } from "./FeedbackDialog";

export function SupportFAB() {
  const [chatOpen, setChatOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <>
      <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-40 flex flex-col items-end gap-2">
        <button
          onClick={() => setFeedbackOpen(true)}
          aria-label="Enviar feedback ou sugestão"
          title="Enviar feedback / sugestão"
          className="h-10 w-10 rounded-full bg-card border border-border text-foreground shadow-lg flex items-center justify-center transition-all hover:scale-105 hover:bg-accent"
        >
          <MessageSquareHeart className="h-4 w-4" />
        </button>

        <button
          onClick={() => setChatOpen(true)}
          aria-label="Falar com o suporte"
          title="Falar com o suporte"
          className="h-12 w-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center transition-all hover:scale-105"
        >
          <LifeBuoy className="h-5 w-5" />
        </button>
      </div>

      <SupportChatWidget open={chatOpen} onOpenChange={setChatOpen} />
      <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </>
  );
}
