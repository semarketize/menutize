import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Lock, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceUrl: string | null;
  orderId: string | null;
  onPaid: () => void;
  onFailed: (reason?: string) => void;
}

/**
 * Modal de pagamento com cartão usando iframe transparente do Asaas (SAQ A).
 * Os dados do cartão NUNCA passam pelo nosso domínio.
 * Aguarda confirmação via Realtime no payment_status do pedido.
 */
export function CardPaymentModal({ open, onOpenChange, invoiceUrl, orderId, onPaid, onFailed }: Props) {
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [waitingConfirmation, setWaitingConfirmation] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (!open || !orderId) return;

    setWaitingConfirmation(false);

    // Realtime: escuta alterações no pedido
    const channel = supabase
      .channel(`order-payment-${orderId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${orderId}`,
        },
        (payload) => {
          const newStatus = (payload.new as any)?.payment_status;
          if (newStatus === "paid") {
            setWaitingConfirmation(true);
            setTimeout(() => onPaid(), 800);
          } else if (newStatus === "failed" || newStatus === "expired") {
            onFailed(newStatus === "expired" ? "Tempo expirado." : "Pagamento recusado.");
          }
        }
      )
      .subscribe();

    channelRef.current = channel;

    // Polling de fallback a cada 8s (caso webhook atrase)
    const pollId = setInterval(async () => {
      const { data } = await supabase
        .from("orders")
        .select("payment_status")
        .eq("id", orderId)
        .maybeSingle();
      if (data?.payment_status === "paid") {
        setWaitingConfirmation(true);
        setTimeout(() => onPaid(), 500);
      } else if (data?.payment_status === "failed" || data?.payment_status === "expired") {
        onFailed(data.payment_status === "expired" ? "Tempo expirado." : "Pagamento recusado.");
      }
    }, 8000);

    return () => {
      clearInterval(pollId);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [open, orderId, onPaid, onFailed]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[95vw] h-[90vh] sm:h-[85vh] p-0 gap-0 flex flex-col">
        <DialogHeader className="px-4 py-3 border-b shrink-0">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4 text-emerald-600" />
            Pagamento Seguro
            <span className="text-xs font-normal text-muted-foreground ml-1">via Asaas</span>
          </DialogTitle>
        </DialogHeader>

        <div className="relative flex-1 overflow-hidden bg-gray-50">
          {invoiceUrl ? (
            <>
              {!iframeLoaded && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              )}
              <iframe
                key={invoiceUrl}
                src={invoiceUrl}
                title="Pagamento"
                className="w-full h-full border-0"
                onLoad={() => setIframeLoaded(true)}
                allow="payment"
              />
              {waitingConfirmation && (
                <div className="absolute inset-0 bg-white/90 flex flex-col items-center justify-center gap-3">
                  <Loader2 className="h-10 w-10 animate-spin text-emerald-600" />
                  <p className="text-sm font-medium">Pagamento confirmado! Redirecionando...</p>
                </div>
              )}
            </>
          ) : (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t bg-white shrink-0 flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground hidden sm:block">
            Seus dados são processados diretamente pelo Asaas com criptografia.
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-muted-foreground"
          >
            <X className="h-4 w-4 mr-1" /> Cancelar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
