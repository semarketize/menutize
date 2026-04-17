import { useEffect, useState } from "react";
import { Clock, AlertTriangle } from "lucide-react";
import { useMenuTheme, hexToRgb } from "@/contexts/MenuThemeContext";

// Toggle to disable the scarcity timer entirely without removing the component.
const SCARCITY_TIMER_ENABLED = true;
const TIMER_DURATION_MS = 5 * 60 * 1000; // 5 min

interface Props {
  restaurantId: string | undefined;
}

function fmtTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function CheckoutScarcityTimer({ restaurantId }: Props) {
  const { primaryColor } = useMenuTheme();
  const [remaining, setRemaining] = useState<number>(TIMER_DURATION_MS);

  useEffect(() => {
    if (!SCARCITY_TIMER_ENABLED || !restaurantId) return;
    const key = `checkout_timer_started_at_${restaurantId}`;
    const now = Date.now();
    let started = Number(sessionStorage.getItem(key) || 0);
    if (!started || now - started > TIMER_DURATION_MS) {
      started = now;
      sessionStorage.setItem(key, String(started));
    }
    const tick = () => setRemaining(Math.max(0, started + TIMER_DURATION_MS - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [restaurantId]);

  if (!SCARCITY_TIMER_ENABLED) return null;

  const expired = remaining <= 0;

  if (expired) {
    return (
      <div className="sticky -top-px z-30 -mx-4 -mt-4 px-4 py-2.5 flex items-center gap-2 text-sm border-b border-red-200 bg-red-50 text-red-700 shadow-sm animate-pulse">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <p className="leading-tight">
          <strong>Atenção:</strong> seu carrinho pode ter sido reservado para outro cliente. Conclua agora!
        </p>
      </div>
    );
  }

  const rgb = hexToRgb(primaryColor);
  return (
    <div
      className="sticky -top-px z-30 -mx-4 -mt-4 px-4 py-2.5 flex items-center gap-2 text-sm border-b shadow-sm"
      style={{
        backgroundColor: "#ffffff",
        borderColor: `rgba(${rgb}, 0.25)`,
        color: primaryColor,
      }}
    >
      <Clock className="h-4 w-4 shrink-0" />
      <p className="leading-tight flex-1">
        <strong>Garanta seu pedido agora</strong> — depois desse tempo seu carrinho pode expirar.
      </p>
      <span className="font-mono font-bold tabular-nums">{fmtTime(remaining)}</span>
    </div>
  );
}
