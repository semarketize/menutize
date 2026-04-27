import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Tv, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useAuth } from "@/contexts/AuthContext";
import { KitchenBoard } from "@/components/kitchen/KitchenBoard";
import type { KitchenOrder } from "@/components/kitchen/KitchenOrderCard";

const ACTIVE_STATUSES = ["pending", "confirmed", "preparing", "ready"] as const;

/**
 * Aba "Modo Cozinha" dentro do hub Pedidos.
 * Mostra o mesmo layout da TV pública, com botões de avanço de status
 * para o admin marcar pedidos como "Pronto" ou "Entregue/Retirado".
 * Usa Realtime direto (logado) — não precisa do polling da rota pública.
 */
export default function KitchenView() {
  const { restaurant } = useRestaurant();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const isReady = !!restaurant?.id && !!user && !authLoading;

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["kitchen-view-orders", restaurant?.id],
    enabled: isReady,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, order_number, display_number, status, order_type, table_number, customer_name, items, notes, scheduled_date, scheduled_time, created_at",
        )
        .eq("restaurant_id", restaurant!.id)
        .in("status", ACTIVE_STATUSES as unknown as ("pending" | "confirmed" | "preparing" | "ready")[])
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as unknown as KitchenOrder[];
    },
  });

  // Realtime — invalida a query quando qualquer pedido do restaurante muda.
  useEffect(() => {
    if (!restaurant?.id) return;
    const channel = supabase
      .channel(`kitchen-view-${restaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${restaurant.id}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["kitchen-view-orders", restaurant.id] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [restaurant?.id, qc]);

  const advance = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase
        .from("orders")
        .update({ status: status as any })
        .eq("id", id)
        .eq("restaurant_id", restaurant!.id);
      if (error) throw error;
    },
    onMutate: ({ id }) => setAdvancingId(id),
    onSettled: () => setAdvancingId(null),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kitchen-view-orders", restaurant?.id] });
    },
    onError: (e) => {
      toast({ title: "Erro", description: (e as Error).message, variant: "destructive" });
    },
  });

  const slug = (restaurant as any)?.slug || restaurant?.id;
  const code = (restaurant as any)?.kitchen_access_code as string | null | undefined;
  const enabled = !!(restaurant as any)?.kitchen_access_enabled;
  const publicUrl =
    enabled && code && slug
      ? `${window.location.origin}/kitchen/${slug}?code=${encodeURIComponent(code)}`
      : null;

  if (!isReady || isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[60vh] w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Barra de ação compacta */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-sm text-muted-foreground">
          Mesma visão da TV da cozinha — aqui você pode marcar pedidos como prontos ou retirados.
        </p>
        <div className="flex gap-2">
          {publicUrl ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => window.open(publicUrl, "_blank", "noopener,noreferrer")}
            >
              <Tv className="h-3.5 w-3.5" />
              Abrir na TV
              <ExternalLink className="h-3 w-3 opacity-60" />
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                toast({
                  title: "Modo Cozinha desativado",
                  description: "Ative o Modo Cozinha em Configurações → Geral para gerar o link da TV.",
                })
              }
            >
              <Tv className="h-3.5 w-3.5" />
              Configurar TV
            </Button>
          )}
        </div>
      </div>

      {!enabled && (
        <Alert>
          <AlertTitle>Modo Cozinha não está ativo</AlertTitle>
          <AlertDescription>
            Você pode operar normalmente por aqui. Para deixar uma TV mostrando os pedidos sem login,
            ative o Modo Cozinha em Configurações.
          </AlertDescription>
        </Alert>
      )}

      <div className="h-[calc(100vh-16rem)] min-h-[480px]">
        <KitchenBoard
          orders={orders}
          mode="admin"
          advancingId={advance.isPending ? advancingId : null}
          onAdvance={(order, next) => advance.mutate({ id: order.id, status: next })}
        />
      </div>

      {advance.isPending && (
        <div className="fixed bottom-4 right-4 bg-background border rounded-md shadow-lg px-3 py-2 flex items-center gap-2 text-sm">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Atualizando pedido…
        </div>
      )}
    </div>
  );
}
