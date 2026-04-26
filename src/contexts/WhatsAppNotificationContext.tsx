import { createContext, useContext, useEffect, useRef, ReactNode } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useQueryClient } from "@tanstack/react-query";

interface WhatsAppNotificationContextType {}

const WhatsAppNotificationContext = createContext<WhatsAppNotificationContextType>({});

export const useWhatsAppNotifications = () => useContext(WhatsAppNotificationContext);

// Beep curto, distinto do som de novo pedido
let sharedAudioCtx: AudioContext | null = null;
function playWhatsAppPing() {
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    osc.type = "sine";
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    /* ignore */
  }
}

export function WhatsAppNotificationProvider({ children }: { children: ReactNode }) {
  const { restaurant } = useRestaurant();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  const lastSoundRef = useRef<number>(0);
  const initialLoadRef = useRef(false);
  const locationRef = useRef(location);
  useEffect(() => { locationRef.current = location; }, [location]);

  useEffect(() => {
    if (!restaurant?.id) return;

    // Marca init para ignorar mensagens históricas que cheguem por
    // qualquer evento residual do Realtime no mount.
    const t = setTimeout(() => { initialLoadRef.current = true; }, 1500);

    const channel = supabase
      .channel(`whatsapp-notify-${restaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "customer_messages",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        (payload) => {
          const msg = payload.new as any;
          if (!msg || msg.direction !== "inbound") return;

          // Invalidações (inbox + badge global)
          queryClient.invalidateQueries({ queryKey: ["whatsapp-inbox-messages", restaurant.id] });

          if (!initialLoadRef.current) return;

          // Suprimir toast se o usuário já está olhando a mesma conversa.
          // Conversations vivem em /admin/crm?tab=conversations (rota nova)
          // e por compatibilidade também em /admin/whatsapp-api?tab=conversas.
          const loc = locationRef.current;
          const params = new URLSearchParams(loc.search);
          const onCrmConversations =
            loc.pathname.startsWith("/admin/crm") && params.get("tab") === "conversations";
          const onWhatsAppRoute = loc.pathname.startsWith("/admin/whatsapp-api");
          const onConversationView = onCrmConversations || onWhatsAppRoute;
          const phoneInUrl = params.get("phone");
          const sameConversation =
            onConversationView &&
            phoneInUrl &&
            phoneInUrl.replace(/\D/g, "").endsWith(String(msg.customer_phone).replace(/\D/g, "").slice(-8));

          if (sameConversation) return;

          // Throttle som a cada 2s para não sobrepor em rajadas
          const now = Date.now();
          if (now - lastSoundRef.current > 2000) {
            lastSoundRef.current = now;
            playWhatsAppPing();
          }

          const title = msg.customer_name || msg.customer_phone || "Cliente";
          const preview = (msg.message_text || (msg.media_url ? "📷 Imagem" : "")).slice(0, 90);

          toast.message(`💬 ${title}`, {
            description: preview || "Nova mensagem no WhatsApp",
            duration: 6000,
            action: {
              label: "Abrir",
              onClick: () => {
                navigate(`/admin/crm?tab=conversations&phone=${encodeURIComponent(msg.customer_phone)}`);
              },
            },
          });
        },
      )
      .subscribe();

    return () => {
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id, queryClient, navigate]);

  return (
    <WhatsAppNotificationContext.Provider value={{}}>
      {children}
    </WhatsAppNotificationContext.Provider>
  );
}
