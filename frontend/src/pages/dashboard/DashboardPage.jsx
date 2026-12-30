import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { agentApi, conversationApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeading } from '@/components/shared/PageHeading';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DashboardOverview } from './DashboardOverview';

export function DashboardPage() {
  const [days, setDays] = useState(7);
  const agents = useQuery({
    queryKey: queryKeys.agents,
    queryFn: async ({ signal }) => (await agentApi.list({ signal })).data?.agents || {},
  });
  const top = useQuery({
    queryKey: ['conversations', 'top-agents', days],
    queryFn: ({ signal }) => conversationApi.topAgents(days, signal),
  });
  const values = Object.values(agents.data ?? {});
  const ranked = top.data?.items ?? [];

  return (
    <AppLayout>
      <PageHeading title="Dashboard" description="Track voice session activity and see which agents are used most."
        action={
          <Select value={String(days)} onValueChange={(value) => setDays(Number(value))}>
            <SelectTrigger aria-label="Dashboard time range"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
            </SelectContent>
          </Select>
        } />
      <DashboardOverview key={days} days={days} agentCount={values.length}
        liveCount={values.filter((agent) => agent.status === 'running').length} agentsLoading={!agents.isSuccess} />

      <Card className="shadow-none">
        <CardHeader className="flex flex-wrap items-start justify-between gap-3">
          <div><CardTitle>Most used agents</CardTitle><p className="mt-1 text-xs text-muted-foreground">Ranked by recorded sessions in this date range.</p></div>
          <Button asChild variant="outline" size="sm"><Link to="/agents">View all agents</Link></Button>
        </CardHeader>
        <CardContent>
          {top.isPending && <p role="status" className="text-sm text-muted-foreground">Loading agent activity…</p>}
          {top.isError && <p role="alert" className="text-sm text-destructive">Couldn’t load agent activity. <Button variant="link" onClick={() => top.refetch()}>Retry</Button></p>}
          {top.isSuccess && !ranked.length && <p className="text-sm text-muted-foreground">No saved agents recorded sessions in this date range.</p>}
          <ol className="divide-y">
            {ranked.map((agent) => (
              <li key={agent.id}>
                <Link to={`/agents/${encodeURIComponent(agent.id)}`} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded py-3 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="min-w-0 break-words text-sm font-medium">{agent.name || agent.id}</span>
                  <span className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">{agent.sessions} {agent.sessions === 1 ? 'session' : 'sessions'}<ArrowUpRight className="size-4" /></span>
                  <span aria-hidden="true" className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${agent.sessions / ranked[0].sessions * 100}%` }} />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </AppLayout>
  );
}
