import { useState } from 'react';
import { ArrowUpRight, AudioLines, Plus, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { CreateAgentDialog } from '@/components/agents/CreateAgentDialog';
import { AgentStatusBadge } from '@/components/shared/AgentStatusBadge';
import { PageHeading } from '@/components/shared/PageHeading';
import { TablePagination } from '@/components/shared/TablePagination';
import { AppLayout } from '@/components/layout/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function AgentsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [engine, setEngine] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const query = useQuery({
    queryKey: queryKeys.agents,
    queryFn: async ({ signal }) => (await agentApi.list({ signal })).data?.agents || {},
  });
  const agents = Object.entries(query.data ?? {}).filter(([id, { config }]) => {
    const matchesEngine = engine === 'all' || config.pipeline_type === engine;
    const text = [id, config.name, config.description, ...['stt', 'llm', 'tts', 'sts'].map((role) => config[role]?.provider)].join(' ');
    return matchesEngine && text.toLowerCase().includes(search.trim().toLowerCase());
  });
  const currentPage = Math.min(page, Math.max(1, Math.ceil(agents.length / pageSize)));

  return (
    <AppLayout>
      <PageHeading title="Agents" description="Create agents and manage their prompts, voices, and provider chains."
        action={<Button onClick={() => setCreateOpen(true)}><Plus />Create agent</Button>} />
      <CreateAgentDialog open={createOpen} onOpenChange={setCreateOpen}
        onCreated={(id) => { setCreateOpen(false); navigate(`/agents/${encodeURIComponent(id)}`); }} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search agents" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            placeholder="Search agents or providers" className="pl-9" />
        </div>
        <Select value={engine} onValueChange={(value) => { setEngine(value); setPage(1); }}>
          <SelectTrigger aria-label="Filter by conversation engine"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All engines</SelectItem>
            <SelectItem value="cascaded">Cascaded voice</SelectItem>
            <SelectItem value="speech-to-speech">Realtime speech</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Loading agents…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">{query.error.message} <Button variant="link" onClick={() => query.refetch()}>Retry</Button></p>}
      {query.isSuccess && agents.length === 0 && (
        <Card className="shadow-none"><CardContent className="py-7 text-sm text-muted-foreground">
          {search.trim() || engine !== 'all' ? 'No agents match these filters.' : 'Create an agent to get started.'}
        </CardContent></Card>
      )}
      {agents.length > 0 && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agents.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(([id, { config, status }]) => {
              const realtime = config.pipeline_type === 'speech-to-speech';
              const providers = [...new Set((realtime ? [config.sts] : [config.stt, config.llm, config.tts]).map((service) => service?.provider).filter(Boolean))];
              return (
                <Card key={id} className="gap-3 shadow-none">
                  <CardHeader className="flex flex-row items-start gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><AudioLines className="size-4" /></span>
                    <div className="min-w-0 flex-1">
                      <CardTitle className="break-words text-sm">{config.name || id}</CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">{realtime ? 'Realtime speech' : 'Cascaded voice'}</p>
                    </div>
                    <AgentStatusBadge status={status} />
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col items-start gap-3">
                    {config.description && <p className="break-words text-sm text-muted-foreground">{config.description}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      {providers.map((provider) => <Badge variant="secondary" key={provider}>{provider}</Badge>)}
                    </div>
                    <Button variant="outline" size="sm" asChild className="mt-auto">
                      <Link aria-label={`Open ${config.name || id}`} to={`/agents/${encodeURIComponent(id)}`}>Open agent<ArrowUpRight /></Link>
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Card className="gap-0 py-0 shadow-none">
            <TablePagination page={currentPage} pageSize={pageSize} total={agents.length}
              onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
          </Card>
        </>
      )}
    </AppLayout>
  );
}
