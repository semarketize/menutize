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
  UserCircle,
  Shield,
  QrCode,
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
import logo from "@/assets/logo-menutize.png";

const menuItems = [
  { title: "Dashboard", url: "/admin", icon: LayoutDashboard },
  { title: "Configurações", url: "/admin/restaurant", icon: Settings },
  { title: "Categorias", url: "/admin/categories", icon: FolderOpen },
  { title: "Produtos", url: "/admin/products", icon: ShoppingBag },
  { title: "Pedidos", url: "/admin/orders", icon: ClipboardList },
  { title: "Modo Garçom", url: "/admin/waiter", icon: Users },
  { title: "QR Codes", url: "/admin/qrcodes", icon: QrCode },
  { title: "Relatórios", url: "/admin/reports", icon: BarChart3 },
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
          <SidebarGroupLabel className="px-4 py-3">
            {!collapsed && <img src={logo} alt="Menutize" className="h-8" />}
            {collapsed && <span className="text-lg font-bold text-primary">M</span>}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) => {
                const link = (
                  <NavLink
                    to={item.url}
                    end={item.url === "/admin"}
                    className="hover:bg-sidebar-accent/50 relative border-l-2 border-transparent"
                    activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary"
                  >
                    <item.icon className="mr-2 h-4 w-4 shrink-0" />
                    {!collapsed && <span>{item.title}</span>}
                    {item.url === "/admin/orders" && pendingCount > 0 && (
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground animate-pulse">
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
        <SidebarMenu>
          {isSuperAdmin && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild>
                <NavLink to="/superadmin" className="hover:bg-sidebar-accent/50 border-l-2 border-transparent" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary">
                  <Shield className="mr-2 h-4 w-4" />
                  {!collapsed && <span>Super Admin</span>}
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink to="/admin/profile" className="hover:bg-sidebar-accent/50 border-l-2 border-transparent" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold !border-l-2 !border-primary">
                <Avatar className="h-5 w-5 mr-2">
                  <AvatarFallback className="text-[10px] bg-primary/10 text-primary">{userInitial}</AvatarFallback>
                </Avatar>
                {!collapsed && <span className="truncate">{user?.email || "Meu Perfil"}</span>}
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut} className="text-sidebar-foreground/70 hover:text-sidebar-foreground">
              <LogOut className="mr-2 h-4 w-4" />
              {!collapsed && <span>Sair</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
