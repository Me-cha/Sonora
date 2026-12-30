import { createElement } from 'react';
import { Activity, AudioLines, Bot, ChartNoAxesCombined, Settings2 } from 'lucide-react';
import { NavLink } from 'react-router-dom';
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
  { to: '/', label: 'Agents', icon: Bot, end: true },
  { to: '/analytics', label: 'Analytics', icon: ChartNoAxesCombined },
  { to: '/providers', label: 'Providers', icon: Settings2 },
];

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon" variant="inset" className="border-0">
      <SidebarHeader className="px-3 py-4">
        <div className="flex items-center gap-2.5 px-1">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><AudioLines className="size-4" /></span>
          <div className="min-w-0 group-data-[collapsible=icon]:hidden">
            <p className="text-sm font-semibold tracking-tight">sonora<span className="text-primary">.</span></p>
            <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-sidebar-foreground/55">voice workspace</p>
          </div>
        </div>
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
        <SidebarGroup className="mt-4 group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Local runtime</SidebarGroupLabel>
          <SidebarGroupContent>
            <div className="mx-2 flex items-center gap-2 rounded-lg border border-sidebar-border/70 bg-sidebar-accent/40 px-3 py-2.5 text-xs text-sidebar-foreground/75">
              <span className="size-2 rounded-full bg-emerald-500 shadow-[0_0_0_3px_oklch(0.7_0.12_150/0.15)]" />
              API and storage are local
            </div>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="p-3 group-data-[collapsible=icon]:hidden">
        <div className="flex items-center gap-2.5 rounded-lg border border-sidebar-border/60 bg-sidebar-accent/30 px-3 py-2.5">
          <div className="grid size-8 place-items-center rounded-full bg-sidebar-accent text-xs font-semibold">M</div>
          <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">Mehul</p><p className="text-[10px] text-sidebar-foreground/55">Local operator</p></div>
          <Activity className="size-4 text-sidebar-foreground/50" />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
