import {
  LayoutDashboard,
  Settings,
  BarChart3,
  FolderOpen,
  ShoppingBag,
  ClipboardList,
  Users,
  Eye,
  LogOut,
  Shield,
  Ticket,
  Star,
  MonitorSmartphone,
  Wallet,
  Package,
  Megaphone,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import { useOrderNotifications } from "@/contexts/OrderNotificationContext";
import { useRestaurant } from "@/hooks/useRestaurant";
import { useUnreadWhatsApp } from "@/hooks/useUnreadWhatsApp";
import { isRestaurantOpen } from "@/lib/restaurant-hours";
import { canPrefetchOnCurrentConnection } from "@/lib/network-prefetch";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";

import logo from "@/assets/logo-menutize.png";

const criticalAdminImports: Record<string, () => Promise<unknown>> = {
  "/admin": () => import("@/pages/admin/Dashboard"),
  "/admin/pedidos": () => import("@/pages/admin/Pedidos"),
  "/admin/caixa": () => import("@/pages/admin/Caixa"),
  "/admin/products": () => import("@/pages/admin/Products"),
  "/admin/restaurant": () => import("@/pages/admin/Restaurant"),
  "/admin/reports": () => import("@/pages/admin/Reports"),
  "/admin/crm": () => import("@/pages/admin/CRM"),
};

function prefetchAdminRoute(path: string) {
  if (!canPrefetchOnCurrentConnection()) return;
  void criticalAdminImports[path]?.().catch(() => undefined);
}

/**
 * Estrutura do menu lateral organizada por intenção do usuário, não por entidade.
 * - Operação: o que move o dia (atender pedido + bater caixa)
 * - Cardápio: o que vendemos
 * - Marketing: relacionamento com cliente
 * - Financeiro & Análise: dinheiro e leitura de números
 * - Conta: configurações da conta/restaurante
 */
const menuGroups = [
  {
    label: "Principal",
    items: [
      { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
    ],
  },
  {
    label: "Operação",
    items: [
      { title: "Pedidos & Entregas", url: "/admin/pedidos", icon: ClipboardList },
      { title: "Caixa & Vendas", url: "/admin/caixa", icon: MonitorSmartphone },
    ],
  },
  {
    label: "Cardápio",
    items: [
      { title: "Categorias", url: "/admin/categories", icon: FolderOpen },
      { title: "Produtos", url: "/admin/products", icon: ShoppingBag },
    ],
  },
  {
    label: "Marketing",
    items: [
      { title: "Clientes (CRM)", url: "/admin/crm", icon: Users },
      { title: "Cupons", url: "/admin/coupons", icon: Ticket },
      { title: "Avaliações", url: "/admin/reviews", icon: Star },
    ],
  },
  {
    label: "Financeiro & Análise",
    items: [
      { title: "Conta Online", url: "/admin/financeiro", icon: Wallet },
      { title: "CMV", url: "/admin/cmv", icon: Package },
      { title: "Relatórios", url: "/admin/reports", icon: BarChart3 },
    ],
  },
];

export function AdminSidebar() {
  const { signOut, isSuperAdmin, loading, user } = useAuth();
  const { pendingCount } = useOrderNotifications();
  const { restaurant } = useRestaurant();
  const { unreadCount: whatsAppUnread } = useUnreadWhatsApp();

  const userInitial = user?.email?.[0]?.toUpperCase() || "U";

  // Manual override (fechado/aberto) tem prioridade sobre working_hours.
  const status = restaurant
    ? isRestaurantOpen(
        (restaurant.working_hours as any) || [],
        restaurant.manually_closed,
        restaurant.manually_opened,
      )
    : null;

  const isOpen = status?.open ?? null;

  const renderNavLink = (item: { title: string; url: string; icon: any }) => (
    <SidebarMenuItem key={item.title}>
      <SidebarMenuButton asChild>
        <NavLink
          to={item.url}
          end={item.url === "/admin"}
          onPointerEnter={() => prefetchAdminRoute(item.url)}
          onFocus={() => prefetchAdminRoute(item.url)}
          className="sidebar-item-glow hover:bg-sidebar-accent/50 relative border-l-2 border-transparent py-2 px-3 rounded-md text-[13px] tracking-wide transition-all duration-200"
          activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary shadow-[inset_0_0_0_1px_hsl(var(--sidebar-primary)/0.1)]"
        >
          <item.icon className="mr-3 h-[18px] w-[18px] shrink-0 transition-colors" />
          <span>{item.title}</span>
          {/* Badge de pedidos pendentes — agora no hub Pedidos & Entregas */}
          {item.url === "/admin/pedidos" && pendingCount > 0 && (
            <span className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground shadow-sm shadow-destructive/30 animate-pulse">
              {pendingCount > 99 ? "99+" : pendingCount}
            </span>
          )}
          {/* Badge global de não-lidas WhatsApp — agora no CRM, onde vivem as conversas */}
          {item.url === "/admin/crm" && whatsAppUnread > 0 && (
            <span className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground shadow-sm shadow-primary/30">
              {whatsAppUnread > 99 ? "99+" : whatsAppUnread}
            </span>
          )}
        </NavLink>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );

  return (
    <Sidebar>
      <SidebarContent>
        {/* Logo */}
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 pt-5 pb-2 mb-0">
            <div className="transition-all duration-300">
              <img src={logo} alt="Menutize" className="h-9" />
            </div>
          </SidebarGroupLabel>
        </SidebarGroup>

        <div className="px-4 my-1">
          <Separator className="bg-sidebar-border/60" />
        </div>

        {/* Restaurant name + status (read-only — controle via Configurações → Horários) */}
        {restaurant && (
          <div className="px-3 pt-1 pb-2">
            <div
              className="flex items-center gap-2.5 bg-sidebar-accent/40 rounded-lg p-2.5"
              title={isOpen !== null ? (isOpen ? "Aberto agora" : "Fechado agora") + " — controle pelos horários em Configurações" : ""}
            >
              {restaurant.logo_url ? (
                <img src={restaurant.logo_url} alt="" className="h-8 w-8 rounded-lg object-cover ring-1 ring-sidebar-border shrink-0" />
              ) : (
                <div className="h-8 w-8 rounded-lg bg-sidebar-accent flex items-center justify-center shrink-0">
                  <span className="text-[11px] font-bold text-sidebar-primary">{restaurant.name?.[0]?.toUpperCase()}</span>
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-[12px] font-semibold text-sidebar-foreground truncate leading-tight">{restaurant.name}</p>
                {isOpen !== null && (
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${isOpen ? "bg-success animate-pulse" : "bg-destructive"}`} />
                    <span className={`text-[10px] ${isOpen ? "text-success" : "text-destructive"}`}>
                      {isOpen ? "Aberto" : "Fechado"}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="px-4 mb-2">
          <Separator className="bg-sidebar-border/60" />
        </div>

        {/* Grouped menu items */}
        {menuGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-0">
            <SidebarGroupLabel className="px-5 text-[10px] uppercase tracking-widest text-sidebar-foreground/40 font-semibold mb-0.5 mt-1">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="space-y-0.5 px-2">
                {group.items.map(renderNavLink)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {/* Settings + Preview */}
        <SidebarGroup className="py-0">
          <SidebarGroupLabel className="px-5 text-[10px] uppercase tracking-widest text-sidebar-foreground/40 font-semibold mb-0.5 mt-1">
            Conta
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu className="space-y-0.5 px-2">
              {renderNavLink({ title: "Configurações", url: "/admin/restaurant", icon: Settings })}
              {renderNavLink({ title: "Preview", url: "/admin/preview", icon: Eye })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <div className="px-4 mb-2">
          <Separator className="bg-sidebar-border/60" />
        </div>
        <SidebarMenu className="space-y-0.5 px-2 pb-3">
          {!loading && isSuperAdmin && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <NavLink to="/superadmin" className="sidebar-item-glow border border-sidebar-border bg-sidebar-accent/30 hover:bg-sidebar-accent/60 border-l-2 border-transparent py-2 px-3 rounded-md text-[13px]" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary border-sidebar-primary/20">
                  <Shield className="mr-3 h-[18px] w-[18px]" />
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                    <span>Super Admin</span>
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">Trocar</Badge>
                  </div>
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink to="/admin/profile" className="sidebar-item-glow hover:bg-sidebar-accent/50 border-l-2 border-transparent py-2 px-3 rounded-md text-[13px]" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary">
                <Avatar className="h-5 w-5 mr-3">
                  <AvatarFallback className="text-[10px] bg-primary/10 text-primary">{userInitial}</AvatarFallback>
                </Avatar>
                <span className="truncate">{user?.email || "Meu Perfil"}</span>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut} className="text-sidebar-foreground/70 hover:text-sidebar-foreground py-2 px-3 text-[13px] transition-colors duration-200">
              <LogOut className="mr-3 h-[18px] w-[18px]" />
              <span>Sair</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
