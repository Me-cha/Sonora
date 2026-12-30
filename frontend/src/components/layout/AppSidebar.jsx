import { createElement } from 'react';
import { LayoutDashboard, ChartNoAxesCombined, Bot, KeyRound } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@/components/ui/sidebar';

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/agents', label: 'Agents', icon: Bot },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
];

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon" variant="inset" className="border-0">
      <SidebarHeader className="px-3 py-4">
        <Link to="/" aria-label="Sonora dashboard" className="flex w-fit items-center gap-2 rounded-md px-1 focus-visible:outline-2 focus-visible:outline-sidebar-ring">
          <img src="/mark.svg" alt="" className="size-8 shrink-0" />
          <span className="whitespace-nowrap text-xl font-semibold tracking-tight group-data-[collapsible=icon]:hidden">sonora</span>
        </Link>
      </SidebarHeader>
      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {links.map(({ to, label, icon: Icon, end }) => (
                <SidebarMenuItem key={to}>
                  <SidebarMenuButton asChild tooltip={label}>
                    <NavLink to={to} end={end} className={({ isActive }) => isActive ? 'text-sidebar-primary' : ''}>
                      {createElement(Icon)}<span>{label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="px-2 pb-4 group-data-[collapsible=icon]:hidden">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild tooltip="API keys">
                  <NavLink to="/api-keys" className={({ isActive }) => isActive ? 'text-sidebar-primary' : ''}>
                    {createElement(KeyRound)}<span>API keys</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Local runtime</SidebarGroupLabel>
          <SidebarGroupContent>
            <div className="mx-2 flex items-center gap-2 rounded-lg border border-sidebar-border/70 bg-sidebar-accent/40 px-3 py-2.5 text-xs text-sidebar-foreground/75">
              <span className="size-2 rounded-full bg-emerald-500 shadow-[0_0_0_3px_oklch(0.7_0.12_150/0.15)]" />
              API and storage are local
            </div>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
