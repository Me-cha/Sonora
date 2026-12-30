import { ChevronRight } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { AppSidebar } from './AppSidebar';

const routeNames = [
  [/^\/$/, 'Agents'],
  [/^\/agents\/new$/, 'New agent'],
  [/^\/agents\/[^/]+$/, 'Agent details'],
  [/^\/analytics$/, 'Analytics'],
  [/^\/providers$/, 'Providers'],
];

export function AppLayout({ children }) {
  const { pathname } = useLocation();
  const title = routeNames.find(([pattern]) => pattern.test(pathname))?.[1] || 'Workspace';
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur sm:px-6">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="h-4" />
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><span>Workspace</span><ChevronRight className="size-3" /><span className="font-medium text-foreground">{title}</span></div>
          <div className="ml-auto flex items-center gap-2"><span className="size-2 rounded-full bg-emerald-500" /><span className="hidden text-xs text-muted-foreground sm:inline">Local environment</span></div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 sm:px-6 lg:px-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
