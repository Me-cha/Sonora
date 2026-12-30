import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { conversationApi } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card';

const lastUsedDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function TopAgents({ days }) {
  const query = useQuery({
    queryKey: ['conversations', 'top-agents', days],
    queryFn: ({ signal }) => conversationApi.topAgents(days, signal),
  });
  const ranked = query.data?.items ?? [];

  return (
    <Card className="gap-3 py-4 shadow-none">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Most used agents</CardTitle>
        <Button asChild size="sm" variant="link"><Link to="/agents">All agents<ArrowUpRight /></Link></Button>
      </CardHeader>
      <CardContent>
        {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading agent activity…</p>}
        {query.isError && <p role="alert" className="text-sm text-destructive">Couldn’t load agent activity. <Button variant="link" onClick={() => query.refetch()}>Retry</Button></p>}
        {query.isSuccess && !ranked.length && <p className="text-sm text-muted-foreground">No saved agents recorded sessions in this date range.</p>}
        {ranked.length > 0 && (
          <ol aria-label="Agents ranked by recorded sessions" className="divide-y">
            {ranked.map((agent, rank) => (
              <li key={agent.id}>
                <Link to={`/agents/${encodeURIComponent(agent.id)}`} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md py-2.5 hover:text-primary focus-visible:outline-2 focus-visible:outline-ring">
                  <span aria-hidden="true" className="grid size-7 place-items-center rounded-md bg-muted text-xs font-semibold tabular-nums">{rank + 1}</span>
                  <div className="min-w-0">
                    <span className="block break-words text-sm font-medium">{agent.name || agent.id}</span>
                    {agent.last_used && <span className="block text-xs text-muted-foreground">Last used {lastUsedDate.format(new Date(agent.last_used))}</span>}
                  </div>
                  <div className="text-right">
                    <span className="block text-sm font-semibold tabular-nums">{agent.sessions}</span>
                    <span className="block text-xs text-muted-foreground">{agent.sessions === 1 ? 'session' : 'sessions'}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
