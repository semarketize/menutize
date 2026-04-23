import {
  ArrowLeftRight,
  LayoutDashboard,
  Store,
  Users,
  ClipboardList,
  LogOut,
  UserCircle,
  FileText,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useAuth } from "@/contexts/AuthContext";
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

const menuItems = [
  { title: "Dashboard", url: "/superadmin", icon: LayoutDashboard },
  { title: "Restaurantes", url: "/superadmin/restaurants", icon: Store },
  { title: "Usuários", url: "/superadmin/users", icon: Users },
  { title: "Pedidos", url: "/superadmin/orders", icon: ClipboardList },
  { title: "API WhatsApp", url: "/superadmin/whatsapp-strategy", icon: FileText },
  { title: "Documentação", url: "/superadmin/docs", icon: FileText },
];

export function SuperAdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const { signOut, isAdmin, isSuperAdmin, loading } = useAuth();

  const visibleMenuItems = menuItems.filter((item) => item.url !== "/superadmin/whatsapp-strategy" || (!loading && isSuperAdmin));

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="px-4 py-3">
            {!collapsed && (
              <div className="space-y-1">
                <span className="block text-lg font-bold text-primary">🛡️ Super Admin</span>
                <span className="block text-[11px] font-medium text-sidebar-foreground/60">Gestão global da plataforma</span>
              </div>
            )}
            {collapsed && <span className="text-lg font-bold text-primary">🛡️</span>}
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {!collapsed && isAdmin && (
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to="/admin"
                      className="rounded-md border border-sidebar-border bg-sidebar-accent/40 text-sidebar-primary hover:bg-sidebar-accent"
                      activeClassName="rounded-md border border-sidebar-primary/20 bg-sidebar-accent text-sidebar-primary font-semibold"
                    >
                      <ArrowLeftRight className="mr-2 h-4 w-4" />
                      <span>Painel do Restaurante</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
              {visibleMenuItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink
                      to={item.url}
                      end={item.url === "/superadmin"}
                      className="hover:bg-sidebar-accent/50"
                      activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold"
                    >
                      <item.icon className="mr-2 h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink to="/admin/profile" className="hover:bg-sidebar-accent/50" activeClassName="bg-sidebar-accent text-sidebar-primary font-semibold">
                <UserCircle className="mr-2 h-4 w-4" />
                {!collapsed && <span>Meu Perfil</span>}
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
