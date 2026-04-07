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
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
import { useOrderNotifications } from "@/contexts/OrderNotificationContext";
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
import logo from "@/assets/logo-menutize.png";

const menuItems = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Configurações", url: "/admin/restaurant", icon: Settings },
  { title: "Categorias", url: "/admin/categories", icon: FolderOpen },
  { title: "Produtos", url: "/admin/products", icon: ShoppingBag },
  { title: "Pedidos", url: "/admin/orders", icon: ClipboardList },
  { title: "Cupons", url: "/admin/coupons", icon: Ticket },
  { title: "Modo Garçom", url: "/admin/waiter", icon: Users },
  { title: "QR Codes", url: "/admin/qrcodes", icon: QrCode },
  { title: "Relatórios", url: "/admin/reports", icon: BarChart3 },
  { title: "Avaliações", url: "/admin/reviews", icon: Star },
  { title: "Preview", url: "/admin/preview", icon: Eye },
];

export function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { signOut, isSuperAdmin, user } = useAuth();
  const { pendingCount } = useOrderNotifications();

  const userInitial = user?.email?.[0]?.toUpperCase() || "U";

  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 pt-5 pb-4 mb-1">
            <div className="transition-all duration-300">
              {!collapsed && <img src={logo} alt="Menutize" className="h-9" />}
              {collapsed && <span className="text-lg font-bold text-primary">M</span>}
            </div>
          </SidebarGroupLabel>

          <div className="px-4 mb-3">
            <Separator className="bg-sidebar-border/60" />
          </div>

          <SidebarGroupContent>
            <SidebarMenu className="space-y-0.5 px-2">
              {menuItems.map((item) => {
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
              })}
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
