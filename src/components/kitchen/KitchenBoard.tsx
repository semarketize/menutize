import { useEffect, useState } from "react";
import { ChefHat, PackageCheck } from "lucide-react";
import { KitchenOrderCard, type KitchenOrder } from "./KitchenOrderCard";

const PRODUCTION_STATUSES = new Set(["pending", "confirmed", "preparing"]);
const PICKUP_STATUSES = new Set(["ready"]);

interface KitchenBoardProps {
  orders: KitchenOrder[];
  /**
   * "public" → tela read-only para TV.
   * "admin"  → mesma visão, mas com botões de avanço de status.
   */
  mode: "public" | "admin";
  /** Chamado quando o admin clica em "Pronto" / "Entregue". */
  onAdvance?: (order: KitchenOrder, nextStatus: string) => void;
  advancingId?: string | null;
}

/**
 * Visão "Modo Cozinha": duas zonas lado a lado.
 *  - Esquerda: pedidos em preparo (cozinha)
 *  - Direita: pedidos prontos para retirada (balcão / cliente)
 *
 * Usado tanto na rota pública /kitchen/:slug quanto na aba dentro do admin.
 */
export function KitchenBoard({ orders, mode, onAdvance, advancingId }: KitchenBoardProps) {
  // Tick a cada 30s para manter o cronômetro vivo sem refazer query.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const productionOrders = orders.filter((o) => PRODUCTION_STATUSES.has(o.status));
  const pickupOrders = orders.filter((o) => PICKUP_STATUSES.has(o.status));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[2fr,1fr] gap-4 h-full min-h-0">
      {/* ESQUERDA — Em preparo */}
      <section className="flex flex-col min-h-0">
        <header className="flex items-center justify-between bg-orange-500 text-white px-4 py-2 rounded-t-lg">
          <div className="flex items-center gap-2">
            <ChefHat className="h-5 w-5" />
            <h2 className="font-bold text-base md:text-lg">Em preparo</h2>
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-semibold">
            {productionOrders.length}
          </span>
        </header>
        <div className="flex-1 overflow-y-auto bg-muted/40 dark:bg-muted/10 p-3 rounded-b-lg">
          {productionOrders.length === 0 ? (
            <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
              Nenhum pedido em preparo no momento.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 auto-rows-min">
              {productionOrders.map((order) => (
                <KitchenOrderCard
                  key={order.id}
                  order={order}
                  now={now}
                  variant="production"
                  actionLabel={mode === "admin" ? "Marcar pronto" : undefined}
                  isAdvancing={advancingId === order.id}
                  onAdvance={
                    mode === "admin" && onAdvance
                      ? () => onAdvance(order, "ready")
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* DIREITA — Pronto para retirada */}
      <section className="flex flex-col min-h-0">
        <header className="flex items-center justify-between bg-emerald-600 text-white px-4 py-2 rounded-t-lg">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-5 w-5" />
            <h2 className="font-bold text-base md:text-lg">Pronto para retirada</h2>
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-semibold">
            {pickupOrders.length}
          </span>
        </header>
        <div className="flex-1 overflow-y-auto bg-muted/40 dark:bg-muted/10 p-3 rounded-b-lg">
          {pickupOrders.length === 0 ? (
            <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
              Nenhum pedido pronto agora.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 auto-rows-min">
              {pickupOrders.map((order) => (
                <KitchenOrderCard
                  key={order.id}
                  order={order}
                  now={now}
                  variant="pickup"
                  actionLabel={mode === "admin" ? "Entregue / Retirado" : undefined}
                  isAdvancing={advancingId === order.id}
                  onAdvance={
                    mode === "admin" && onAdvance
                      ? () => {
                          // Para mesa/balcão vamos para "delivered"; para delivery, "out_for_delivery".
                          const next =
                            order.order_type === "delivery" ? "out_for_delivery" : "delivered";
                          onAdvance(order, next);
                        }
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
