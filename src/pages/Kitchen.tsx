import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Maximize, Minimize, Volume2, VolumeX, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { KitchenBoard } from "@/components/kitchen/KitchenBoard";
import type { KitchenOrder } from "@/components/kitchen/KitchenOrderCard";

const POLL_INTERVAL_MS = 8000;

interface KitchenResponse {
  restaurant: { name: string };
  orders: KitchenOrder[];
  server_time: string;
}

/** Beep curto para alertar a cozinha quando entra ou fica pronto um pedido. */
let sharedAudio: AudioContext | null = null;
function playKitchenBeep() {
  try {
    if (!sharedAudio) {
      sharedAudio = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = sharedAudio;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.type = "sine";
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    /* ignore */
  }
}

export default function Kitchen() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const code = searchParams.get("code") ?? "";

  const [soundOn, setSoundOn] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  const previousIdsRef = useRef<{ all: Set<string>; ready: Set<string> }>({
    all: new Set(),
    ready: new Set(),
  });
  const initializedRef = useRef(false);

  // Relógio
  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000 * 30);
    return () => clearInterval(id);
  }, []);

  const enabled = !!slug && !!code;

  const query = useQuery<KitchenResponse>({
    queryKey: ["kitchen-orders", slug, code],
    enabled,
    refetchInterval: POLL_INTERVAL_MS,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke("kitchen-orders", {
        body: { slug, code },
      });
      if (error) {
        // Edge function returns JSON with `error` key for 4xx; surface a stable message
        const msg =
          (typeof error === "object" && error && "message" in error && (error as any).message) ||
          "kitchen_unavailable";
        throw new Error(String(msg));
      }
      if (!data || typeof data !== "object" || !("orders" in data)) {
        throw new Error("invalid_response");
      }
      return data as KitchenResponse;
    },
  });

  const orders = query.data?.orders ?? [];
  const restaurantName = query.data?.restaurant?.name ?? "Cozinha";

  // Detect new arrivals + new "ready" status to play a beep.
  useEffect(() => {
    if (!query.data) return;
    const all = new Set(orders.map((o) => o.id));
    const ready = new Set(orders.filter((o) => o.status === "ready").map((o) => o.id));

    if (!initializedRef.current) {
      previousIdsRef.current = { all, ready };
      initializedRef.current = true;
      return;
    }

    const newOrder = [...all].some((id) => !previousIdsRef.current.all.has(id));
    const newReady = [...ready].some((id) => !previousIdsRef.current.ready.has(id));

    if (soundOn && (newOrder || newReady)) {
      playKitchenBeep();
    }

    previousIdsRef.current = { all, ready };
  }, [query.data, orders, soundOn]);

  // Fullscreen
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  // Estados de erro / acesso
  const errorState = useMemo(() => {
    if (!enabled) {
      return {
        title: "Acesso restrito",
        description: "Esta tela exige um código de acesso. Peça para o gerente abrir o link completo no painel.",
      };
    }
    if (query.isError) {
      const msg = String((query.error as Error)?.message || "");
      if (msg.includes("kitchen_disabled")) {
        return {
          title: "Modo Cozinha desativado",
          description:
            "Este restaurante ainda não ativou o painel da cozinha. Ative em Configurações para usar esta tela.",
        };
      }
      if (msg.includes("invalid_code")) {
        return {
          title: "Código inválido",
          description: "O código de acesso não confere. Gere um novo link no painel administrativo.",
        };
      }
      if (msg.includes("restaurant_not_found")) {
        return {
          title: "Restaurante não encontrado",
          description: "Confira o link — não localizamos esse estabelecimento.",
        };
      }
      return {
        title: "Não foi possível carregar",
        description: "Verifique a conexão com a internet. A tela tentará automaticamente.",
      };
    }
    return null;
  }, [enabled, query.isError, query.error]);

  if (errorState) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <Helmet>
          <title>Modo Cozinha — Acesso bloqueado</title>
          <meta name="robots" content="noindex,nofollow" />
        </Helmet>
        <div className="max-w-md text-center space-y-3">
          <WifiOff className="h-10 w-10 mx-auto text-muted-foreground" />
          <h1 className="text-2xl font-bold">{errorState.title}</h1>
          <p className="text-muted-foreground">{errorState.description}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-background overflow-hidden">
      <Helmet>
        <title>{`Cozinha — ${restaurantName}`}</title>
        <meta name="robots" content="noindex,nofollow" />
      </Helmet>

      {/* Header */}
      <header className="bg-foreground text-background px-4 py-2 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-base md:text-lg font-bold truncate">{restaurantName}</h1>
          <Badge variant="secondary" className="text-[10px]">Modo Cozinha</Badge>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xl md:text-2xl font-bold tabular-nums">
            {clock.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </span>
          <span className="text-xs hidden md:inline opacity-80">
            {orders.length} pedidos · atualiza a cada 8s
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="text-background hover:bg-background/10"
            onClick={() => setSoundOn((s) => !s)}
            aria-label={soundOn ? "Desativar som" : "Ativar som"}
          >
            {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="text-background hover:bg-background/10"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? "Sair de tela cheia" : "Tela cheia"}
          >
            {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </Button>
          {query.isFetching && <Loader2 className="h-4 w-4 animate-spin opacity-70" />}
        </div>
      </header>

      {/* Board */}
      <main className="flex-1 min-h-0 p-3 md:p-4">
        {query.isLoading ? (
          <div className="h-full flex items-center justify-center text-muted-foreground">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : (
          <KitchenBoard orders={orders} mode="public" />
        )}
      </main>
    </div>
  );
}
