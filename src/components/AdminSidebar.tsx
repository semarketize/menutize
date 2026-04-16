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
  QrCode,
  Ticket,
  Star,
  Power,
  Loader2,
  MonitorSmartphone,
  Wallet,
  Package,
  ChefHat,
  Receipt,
} from "lucide-react";
import { HelmetIcon } from "@/components/icons/HelmetIcon";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import { useOrderNotifications } from "@/contexts/OrderNotificationContext";
import { useRestaurant } from "@/hooks/useRestaurant";
import { isRestaurantOpen } from "@/lib/restaurant-hours";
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
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import logo from "@/assets/logo-menutize.png";

const menuGroups = [
  {
    label: "Principal",
    items: [
      { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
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
    label: "Operação",
    items: [
      { title: "Pedidos", url: "/admin/orders", icon: ClipboardList },
      { title: "Cozinha (KDS)", url: "/admin/kds", icon: ChefHat },
      { title: "Entregadores", url: "/admin/drivers", icon: HelmetIcon },
      { title: "PDV / Caixa", url: "/admin/pos", icon: MonitorSmartphone },
      { title: "Operadores", url: "/admin/cash-register", icon: Wallet },
      { title: "Modo Garçom", url: "/admin/waiter", icon: Users },
      { title: "QR Codes", url: "/admin/qrcodes", icon: QrCode },
    ],
  },
  {
    label: "Negócio",
    items: [
      { title: "Clientes (CRM)", url: "/admin/crm", icon: Users },
      { title: "Fiado", url: "/admin/fiado", icon: Receipt },
      { title: "Cupons", url: "/admin/coupons", icon: Ticket },
      { title: "CMV", url: "/admin/cmv", icon: Package },
      { title: "Relatórios", url: "/admin/reports", icon: BarChart3 },
      { title: "Avaliações", url: "/admin/reviews", icon: Star },
    ],
  },
];

export function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { signOut, isSuperAdmin, user } = useAuth();
  const { pendingCount } = useOrderNotifications();
  const { restaurant, toggleManualClose, isTogglingClose } = useRestaurant();

  const userInitial = user?.email?.[0]?.toUpperCase() || "U";

  const status = restaurant
    ? isRestaurantOpen(
        (restaurant.working_hours as any) || [],
        restaurant.manually_closed || false,
        restaurant.manually_opened || false
      )
    : null;

  const isOpen = status?.open ?? null;

  const handleToggleOpen = async () => {
    if (!restaurant || isTogglingClose) return;
    if (isOpen) {
      // Force close
      await toggleManualClose(true);
    } else {
      // Force open — clear manually_closed and set manually_opened
      await toggleManualClose(false);
    }
  };

  const renderNavLink = (item: { title: string; url: string; icon: any }) => {
    const link = (
      <NavLink
        to={item.url}
        end={item.url === "/admin"}
        className="sidebar-item-glow hover:bg-sidebar-accent/50 relative border-l-2 border-transparent py-2 px-3 rounded-md text-[13px] tracking-wide transition-all duration-200"
        activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary shadow-[inset_0_0_0_1px_hsl(var(--sidebar-primary)/0.1)]"
      >
        <item.icon className="mr-3 h-[18px] w-[18px] shrink-0 transition-colors" />
        {!collapsed && <span>{item.title}</span>}
        {item.url === "/admin/orders" && pendingCount > 0 && (
          <span className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground shadow-sm shadow-destructive/30 animate-pulse">
            {pendingCount > 99 ? "99+" : pendingCount}
          </span>
        )}
      </NavLink>
    );

    return (
      <SidebarMenuItem key={item.title}>
        <SidebarMenuButton asChild>
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.title}</TooltipContent>
            </Tooltip>
          ) : (
            link
          )}
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        {/* Logo */}
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 pt-5 pb-2 mb-0">
            <div className="transition-all duration-300">
              {!collapsed && <img src={logo} alt="Menutize" className="h-9" />}
              {collapsed && <span className="text-lg font-bold text-primary">M</span>}
            </div>
          </SidebarGroupLabel>
        </SidebarGroup>

        <div className="px-4 my-1">
          <Separator className="bg-sidebar-border/60" />
        </div>

        {/* Restaurant name + status */}
        {restaurant && !collapsed && (
          <div className="px-3 pt-1 pb-2">
            <div className="flex items-center gap-2.5 bg-sidebar-accent/40 rounded-lg p-2.5">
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
              {isOpen !== null && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div>
                      <Switch
                        checked={isOpen}
                        onCheckedChange={handleToggleOpen}
                        disabled={isTogglingClose}
                        className="scale-75 data-[state=checked]:bg-success"
                      />
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="text-xs">
                    {isOpen ? "Fechar restaurante agora" : "Abrir restaurante agora"}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>
        )}

        <div className="px-4 mb-2">
          <Separator className="bg-sidebar-border/60" />
        </div>

        {/* Grouped menu items */}
        {menuGroups.map((group) => (
          <SidebarGroup key={group.label} className="py-0">
            {!collapsed && (
              <SidebarGroupLabel className="px-5 text-[10px] uppercase tracking-widest text-sidebar-foreground/40 font-semibold mb-0.5 mt-1">
                {group.label}
              </SidebarGroupLabel>
            )}
            <SidebarGroupContent>
              <SidebarMenu className="space-y-0.5 px-2">
                {group.items.map(renderNavLink)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {/* Settings + Preview */}
        <SidebarGroup className="py-0">
          {!collapsed && (
            <SidebarGroupLabel className="px-5 text-[10px] uppercase tracking-widest text-sidebar-foreground/40 font-semibold mb-0.5 mt-1">
              Conta
            </SidebarGroupLabel>
          )}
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
          {isSuperAdmin && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <NavLink to="/superadmin" className="sidebar-item-glow hover:bg-sidebar-accent/50 border-l-2 border-transparent py-2 px-3 rounded-md text-[13px]" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary">
                  <Shield className="mr-3 h-[18px] w-[18px]" />
                  {!collapsed && <span>Super Admin</span>}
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
                {!collapsed && <span className="truncate">{user?.email || "Meu Perfil"}</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut} className="text-sidebar-foreground/70 hover:text-sidebar-foreground py-2 px-3 text-[13px] transition-colors duration-200">
              <LogOut className="mr-3 h-[18px] w-[18px]" />
              {!collapsed && <span>Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
