import { BarChart3, MessageSquareDashed, Receipt, Store, Users } from "lucide-react";
import { useSuperRestaurants, useSuperUsers, useSuperWhatsAppOperations } from "@/hooks/useSuperAdmin";
import { SuperAdminMetricCard, SuperAdminSurface } from "@/components/superadmin/SuperAdminPrimitives";

export default function SuperAdoption() {
  const { data: restaurants = [], isLoading: loadingRestaurants } = useSuperRestaurants();
  const { data: users = [], isLoading: loadingUsers } = useSuperUsers();
  const { data: whatsapp, isLoading: loadingWhatsApp } = useSuperWhatsAppOperations();

  const totalRestaurants = restaurants.length;
  const activeRestaurants = restaurants.filter((restaurant) => restaurant.is_active).length;
  const admins = users.filter((user) => user.roles.includes("admin")).length;
  const superAdmins = users.filter((user) => user.roles.includes("super_admin")).length;
  const whatsappConfigured = whatsapp?.counts.configured || 0;

  const adoptionItems = [
    {
      label: "Restaurantes ativos",
      value: `${activeRestaurants}/${Math.max(totalRestaurants, 1)}`,
      description: "Base operacional atualmente ativa.",
    },
    {
      label: "WhatsApp configurado",
      value: `${whatsappConfigured}/${Math.max(totalRestaurants, 1)}`,
      description: "Canais preparados para comunicação automatizada.",
    },
    {
      label: "Usuários admin",
      value: String(admins),
      description: "Perfis com capacidade operacional.",
    },
    {
      label: "Usuários superadmin",
      value: String(superAdmins),
      description: "Perfis com visão e governança global.",
    },
  ];

  const isLoading = loadingRestaurants || loadingUsers || loadingWhatsApp;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SuperAdminMetricCard title="Base total" value={String(totalRestaurants)} description="Restaurantes cadastrados" icon={<Store className="h-4 w-4" />} />
        <SuperAdminMetricCard title="Operação ativa" value={String(activeRestaurants)} description="Restaurantes usando a plataforma" icon={<BarChart3 className="h-4 w-4" />} tone="success" />
        <SuperAdminMetricCard title="Admins ativos" value={String(admins)} description="Usuários de gestão operacional" icon={<Users className="h-4 w-4" />} />
        <SuperAdminMetricCard title="WhatsApp pronto" value={String(whatsappConfigured)} description="Canais configurados" icon={<MessageSquareDashed className="h-4 w-4" />} />
      </div>

      <SuperAdminSurface title="Adoção por capacidade" description="Indicadores iniciais para acompanhar maturidade da base.">
        {isLoading ? (
          <div className="py-10 text-sm text-muted-foreground">Carregando adoção...</div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {adoptionItems.map((item) => (
              <div key={item.label} className="rounded-lg border border-border bg-card px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{item.label}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                  </div>
                  <div className="inline-flex h-10 min-w-16 items-center justify-center rounded-md border border-border bg-muted/30 px-3 text-base font-semibold text-foreground">
                    {item.value}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </SuperAdminSurface>

      <SuperAdminSurface title="Próximo passo sugerido" description="Ações para aumentar ativação e uso dos módulos.">
        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/20 px-4 py-4">
          <Receipt className="mt-0.5 h-4 w-4 text-primary" />
          <p className="text-sm text-muted-foreground">
            Priorize restaurantes ativos sem WhatsApp configurado e usuários com papel administrativo incompleto para acelerar adoção operacional.
          </p>
        </div>
      </SuperAdminSurface>
    </div>
  );
}