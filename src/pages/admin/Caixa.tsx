import { MonitorSmartphone, Wallet, Receipt } from "lucide-react";
import { PageHeader } from "@/components/admin/PageHeader";
import { HubTabs, type HubTabDefinition } from "@/components/admin/HubTabs";

/**
 * Hub "Caixa & Vendas".
 * Concentra o dia-a-dia do balcão:
 *  - PDV: venda presencial
 *  - Caixa: abertura, fechamento, operadores e movimentos
 *  - Fiado: contas em aberto por cliente
 *
 * O gerenciamento de operadores faz parte da aba "Caixa" porque já
 * vive lá hoje (mesma página de abertura/fechamento). Nenhuma
 * lógica é duplicada — só a hierarquia de páginas mudou.
 */
export default function Caixa() {
  const tabs: HubTabDefinition[] = [
    {
      value: "pdv",
      label: "PDV",
      icon: MonitorSmartphone,
      loader: () => import("./POS"),
    },
    {
      value: "caixa",
      label: "Caixa & Operadores",
      icon: Wallet,
      loader: () => import("./CashRegister"),
    },
    {
      value: "fiado",
      label: "Fiado",
      icon: Receipt,
      loader: () => import("./CustomerTabs"),
    },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Caixa & Vendas"
        description="Vendas no balcão, controle de caixa, operadores e contas em aberto."
        icon={<MonitorSmartphone className="h-5 w-5 text-primary" />}
      />
      <HubTabs tabs={tabs} />
    </div>
  );
}
