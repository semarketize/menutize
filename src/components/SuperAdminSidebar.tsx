import type { ComponentType } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  BadgeCheck,
  BarChart3,
  ClipboardList,
  FileText,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MessageSquareDashed,
  Shield,
  Store,
  UserCircle,
  Users,
  Workflow,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { WhatsAppIcon } from "@/components/icons/WhatsAppIcon";
import { useAuth } from "@/contexts/AuthContext";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

type SuperMenuItem = {
  title: string;
  url: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
  superOnly?: boolean;
};

const menuGroups: Array<{ label: string; items: SuperMenuItem[] }> = [
  {
    label: "Visão geral",
    items: [
      { title: "Dashboard executivo", url: "/superadmin", icon: LayoutDashboard },
      { title: "Central de alertas", url: "/superadmin/alerts", icon: AlertTriangle, badge: "Hot" },
    ],
  },
  {
    label: "Operação",
    items: [
      { title: "Restaurantes", url: "/superadmin/restaurants", icon: Store },
      { title: "Pedidos globais", url: "/superadmin/orders", icon: ClipboardList },
      { title: "Usuários e acessos", url: "/superadmin/users", icon: Users },
      { title: "Ativações de pagamento", url: "/superadmin/payment-activations", icon: BadgeCheck, superOnly: true },
      { title: "Atendimento", url: "/superadmin/atendimento", icon: LifeBuoy },
      { title: "WhatsApp API", url: "/superadmin/whatsapp-strategy", icon: WhatsAppIcon, superOnly: true },
      { title: "Fila antibanimento", url: "/superadmin/whatsapp-antiban", icon: Gauge, superOnly: true },
    ],
  },
  {
    label: "Inteligência",
    items: [
      { title: "Métricas e receita", url: "/superadmin/metrics", icon: BarChart3 },
      { title: "Saúde da plataforma", url: "/superadmin/health", icon: LifeBuoy },
      { title: "Adoção da plataforma", url: "/superadmin/adoption", icon: Workflow },
    ],
  },
  {
    label: "Estratégia",
    items: [
      { title: "Estratégia & Roadmap", url: "/superadmin/docs", icon: FileText },
      { title: "Teste E2E Pagar.me", url: "/superadmin/payments-e2e-test", icon: FlaskConical, superOnly: true },
    ],
  },
];

export function SuperAdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { signOut, isAdmin, isSuperAdmin, loading, user } = useAuth();

  const visibleGroups = menuGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.superOnly || (!loading && isSuperAdmin)),
    }))
    .filter((group) => group.items.length > 0);

  const badgeMap: Record<string, string> = {
    "/superadmin/alerts": "6",
    "/superadmin/restaurants": "12",
    "/superadmin/orders": "18",
    "/superadmin/users": "4",
    "/superadmin/whatsapp-strategy": "3",
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="gap-3 border-b border-sidebar-border/80 px-3 py-4">
        <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/60 p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sidebar-primary/15 text-sidebar-primary">
              <Shield className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-sidebar-foreground">Centro de comando</p>
                <p className="text-xs text-sidebar-foreground/60">Gestão global, alertas e governança</p>
              </div>
            )}
          </div>
        </div>
        {!collapsed && (
          <div className="rounded-lg border border-sidebar-border/80 bg-sidebar-accent/30 px-3 py-2">
            <p className="text-[11px] uppercase tracking-[0.16em] text-sidebar-foreground/50">Ambiente</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-sidebar-foreground">Operação global</span>
              <Badge variant="secondary" className="h-5 bg-sidebar-primary/15 text-sidebar-primary">Ativo</Badge>
            </div>
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        {isAdmin && (
          <SidebarGroup className="pt-3">
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild variant="outline" size="lg" tooltip="Ir para painel do restaurante">
                    <NavLink
                      to="/admin"
                      className="rounded-md border border-sidebar-border bg-sidebar-accent/40 text-sidebar-primary hover:bg-sidebar-accent"
                      activeClassName="rounded-md border border-sidebar-primary/20 bg-sidebar-accent text-sidebar-primary font-semibold"
                    >
                      <ArrowLeftRight className="mr-2 h-4 w-4" />
                      {!collapsed && <span>Painel do Restaurante</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {visibleGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-1">
            <SidebarGroupLabel className="px-3 text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/45">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="px-2">
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild tooltip={item.title} className="sidebar-item-glow">
                      <NavLink
                        to={item.url}
                        end={item.url === "/superadmin"}
                        className={cn("relative hover:bg-sidebar-accent/50", collapsed ? "justify-center" : "")}
                        activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold"
                      >
                        <item.icon className="mr-2 h-4 w-4" />
                        {!collapsed && <span>{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                    {!collapsed && (badgeMap[item.url] || item.badge) ? <SidebarMenuBadge>{badgeMap[item.url] || item.badge}</SidebarMenuBadge> : null}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <Separator className="bg-sidebar-border/70" />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink to="/admin/profile" className="hover:bg-sidebar-accent/50" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold">
                <UserCircle className="mr-2 h-4 w-4" />
                {!collapsed && <span>{user?.email || "Meu Perfil"}</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={signOut}
              className="text-sidebar-foreground/70 hover:text-sidebar-foreground"
            >
              <LogOut className="mr-2 h-4 w-4" />
              {!collapsed && <span>Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
