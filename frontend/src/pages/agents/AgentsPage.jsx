import { useMemo, useState } from 'react';
import { Activity, ArrowUpRight, AudioLines, Bot, Plus, Search, Server } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { CreateAgentDialog } from '@/components/agents/CreateAgentDialog';
import { AgentStatusBadge } from '@/components/shared/AgentStatusBadge';
import { PageHeading } from '@/components/shared/PageHeading';
import { AppLayout } from '@/components/layout/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const emptyAgents = {};

function AgentLoading() {
  return <div className="space-y-3">{Array.from({ length: 4 }, (_, index) => <Skeleton className="h-16 w-full rounded-xl" key={index} />)}</div>;
}

export function AgentsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const query = useQuery({
    queryKey: queryKeys.agents,
    queryFn: async ({ signal }) => (await agentApi.list({ signal })).data?.agents || {},
  });
  const agents = query.data ?? emptyAgents;
  const filtered = useMemo(() => Object.entries(agents).filter(([id, agent]) => {
    const haystack = `${id} ${agent.config?.name || ''} ${agent.config?.description || ''} ${agent.config?.pipeline_type || ''}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  }), [agents, search]);
  const values = Object.values(agents);
  const liveCount = values.filter((agent) => agent.status === 'running').length;
  const failedCount = values.filter((agent) => agent.status === 'failed').length;

  return (
    <AppLayout>
      <PageHeading
        eyebrow="BUILD · VOICE AGENTS"
        title="Your agents"
        description="Configure the voice, instructions, and providers behind each local agent."
        action={<Button onClick={() => setCreateOpen(true)}><Plus />Create agent</Button>}
      />
      <CreateAgentDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={(id) => { setCreateOpen(false); navigate(`/agents/${encodeURIComponent(id)}`); }} />

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Workspace overview">
        <Card className="shadow-none">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="grid size-10 place-items-center rounded-xl bg-muted"><Bot className="size-4 text-muted-foreground" /></span>
            <div><p className="text-xs text-muted-foreground">Saved agents</p><p className="mt-0.5 text-xl font-semibold tracking-tight">{query.isLoading ? '—' : String(values.length).padStart(2, '0')}</p></div>
            <span className="ml-auto text-xs text-muted-foreground">Configurations</span>
          </CardContent>
        </Card>
        <Card className="shadow-none">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="grid size-10 place-items-center rounded-xl bg-emerald-500/10"><AudioLines className="size-4 text-emerald-700" /></span>
            <div><p className="text-xs text-muted-foreground">Live sessions</p><p className="mt-0.5 text-xl font-semibold tracking-tight">{query.isLoading ? '—' : String(liveCount).padStart(2, '0')}</p></div>
            <Badge variant={failedCount ? 'destructive' : 'secondary'} className="ml-auto">{failedCount ? `${failedCount} need attention` : 'Runtime ready'}</Badge>
          </CardContent>
        </Card>
        <Card className="hidden shadow-none xl:block">
          <CardContent className="flex items-center gap-3 p-4">
            <span className="grid size-10 place-items-center rounded-xl bg-muted"><Server className="size-4 text-muted-foreground" /></span>
            <div><p className="text-xs text-muted-foreground">Connection</p><p className="mt-0.5 text-sm font-semibold">Local API</p></div>
            <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground"><span className={`size-2 rounded-full ${query.isError ? 'bg-destructive' : 'bg-emerald-500'}`} />{query.isError ? 'Unavailable' : 'Connected'}</div>
          </CardContent>
        </Card>
      </section>

      <Card className="overflow-hidden shadow-none">
        <CardHeader className="gap-4 border-b sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <div><CardTitle className="text-base">Agent configurations</CardTitle><p className="mt-1 text-xs text-muted-foreground">Saved prompts, provider chains, and runtime state.</p></div>
          <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search agents" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find an agent…" className="pl-9" /></div>
        </CardHeader>
        <CardContent className="p-0">
          {query.isLoading ? <div className="p-4"><AgentLoading /></div> : query.isError ? (
            <div className="m-4 rounded-xl border border-destructive/30 bg-destructive/5 p-5"><p className="text-sm font-medium">Couldn’t load agents</p><p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p><Button className="mt-4" size="sm" variant="outline" onClick={() => query.refetch()}>Retry request</Button></div>
          ) : filtered.length ? (
            <Table>
              <TableHeader><TableRow><TableHead>Agent</TableHead><TableHead className="hidden md:table-cell">Conversation engine</TableHead><TableHead className="hidden sm:table-cell">Providers</TableHead><TableHead>Runtime</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
              <TableBody>{filtered.map(([id, agent]) => {
                const config = agent.config || {};
                const providers = config.pipeline_type === 'speech-to-speech'
                  ? [config.sts?.provider].filter(Boolean)
                  : [config.stt?.provider, config.llm?.provider, config.tts?.provider].filter(Boolean);
                return <TableRow key={id}>
                  <TableCell><Link className="group flex min-w-0 items-center gap-3" to={`/agents/${encodeURIComponent(id)}`}><span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-card text-primary"><AudioLines className="size-4" /></span><span className="min-w-0"><span className="block truncate font-medium group-hover:underline">{config.name || id}</span><span className="mt-0.5 block truncate font-mono text-[11px] text-muted-foreground">{id}</span>{config.description && <span className="mt-1 block max-w-md truncate text-xs text-muted-foreground">{config.description}</span>}</span></Link></TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{config.pipeline_type === 'speech-to-speech' ? 'Realtime speech' : 'Cascaded voice'}</TableCell>
                  <TableCell className="hidden sm:table-cell"><div className="flex flex-wrap gap-1">{providers.length ? providers.map((provider, index) => <Badge key={`${provider}-${index}`} variant="secondary" className="font-normal">{provider}</Badge>) : <span className="text-xs text-muted-foreground">Not configured</span>}</div></TableCell>
                  <TableCell><AgentStatusBadge status={agent.status} /></TableCell>
                  <TableCell><Button asChild variant="ghost" size="icon-sm" aria-label={`Open ${config.name || id}`}><Link to={`/agents/${encodeURIComponent(id)}`}><ArrowUpRight /></Link></Button></TableCell>
                </TableRow>;
              })}</TableBody>
            </Table>
          ) : (
            <div className="flex flex-col items-center px-6 py-16 text-center"><span className="grid size-12 place-items-center rounded-2xl border bg-muted/50"><Activity className="size-5 text-muted-foreground" /></span><h2 className="mt-4 text-sm font-semibold">{search ? 'No matching agents' : 'Start with one agent'}</h2><p className="mt-1 max-w-sm text-sm text-muted-foreground">{search ? 'Try another name or clear the search.' : 'Choose a template, then customize its instructions and providers in the agent workspace.'}</p>{!search && <Button onClick={() => setCreateOpen(true)} className="mt-5" variant="outline"><Plus />Create your first agent</Button>}</div>
          )}
        </CardContent>
      </Card>

      <footer className="mt-5 flex flex-col gap-1 text-[11px] text-muted-foreground sm:flex-row sm:justify-between"><span>LOCAL WORKSPACE · PROVIDER KEYS STAY ON THE BACKEND</span><span>{query.isFetching && !query.isLoading ? 'Refreshing cache…' : 'Live status updates on session events'}</span></footer>
    </AppLayout>
  );
}
