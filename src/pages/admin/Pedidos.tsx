import { ClipboardList, ChefHat, Users, Tv } from "lucide-react";
import { HelmetIcon } from "@/components/icons/HelmetIcon";
import { PageHeader } from "@/components/admin/PageHeader";
import { HubTabs, type HubTabDefinition } from "@/components/admin/HubTabs";
import { useOrderNotifications } from "@/contexts/OrderNotificationContext";

/**
 * Hub "Pedidos & Entregas".
 * Agrupa em uma única página o fluxo operacional de pedido:
 * Lista → Cozinha (KDS) → Entregadores → Modo Garçom.
 *
 * Cada aba carrega a página original sob demanda via lazy import,
 * preservando todo o comportamento (queries, realtime, atalhos).
 */
export default function Pedidos() {
  const { pendingCount } = useOrderNotifications();

  const tabs: HubTabDefinition[] = [
    {
      value: "lista",
      label: "Pedidos",
      icon: ClipboardList,
      badge: pendingCount,
      loader: () => import("./Orders"),
    },
    {
      value: "kds",
      label: "Cozinha (KDS)",
      icon: ChefHat,
      loader: () => import("./KDS"),
    },
    {
      value: "modo-cozinha",
      label: "Modo Cozinha",
      icon: Tv,
      loader: () => import("./KitchenView"),
    },
    {
      value: "entregadores",
      label: "Entregadores",
      // HelmetIcon não é um LucideIcon, então renderizamos via element-only badge
      icon: undefined,
      loader: () => import("./Drivers"),
    },
    {
      value: "garcom",
      label: "Modo Garçom",
      icon: Users,
      loader: () => import("./WaiterMode"),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Pedidos & Entregas"
        description="Acompanhe pedidos, cozinha, entregadores e atendimento de mesa em um só lugar."
        icon={<ClipboardList className="h-5 w-5 text-primary" />}
      />
      <HubTabs tabs={tabs} />
    </div>
  );
}
