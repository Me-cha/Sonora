import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Search } from 'lucide-react';
import { SessionDetail } from './SessionDetail';
import { duration } from './format';
import { conversationApi } from '@/api/client';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeading } from '@/components/shared/PageHeading';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';

import { TablePagination } from '@/components/shared/TablePagination';

export function AnalyticsPage() {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [agentId, setAgentId] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const returnFocus = useRef(null);
  const agents = useQuery({
    queryKey: ['conversations', 'agents'],
    queryFn: ({ signal }) => conversationApi.agents(signal),
    select: ({ items }) => [...items].sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id)),
  });
  const filters = { offset: (page - 1) * pageSize, limit: pageSize, agentId, search: search.trim(), sort };
  const history = useQuery({
    queryKey: ['conversations', 'list', filters],
    queryFn: ({ signal }) => conversationApi.list({ ...filters, signal }),
    staleTime: 0,
  });

  function openSession(event, id) {
    returnFocus.current = event.currentTarget.querySelector('button');
    setSelected(id);
    setDrawerOpen(true);
  }

  return (
    <AppLayout>
      <PageHeading
        title="Analytics"
        description="Review transcripts, response times, and settings from browser tests and phone calls."
        action={<Button variant="outline" onClick={() => { history.refetch(); agents.refetch(); }} disabled={history.isFetching}><RefreshCw />Refresh</Button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:max-w-xs">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Search conversations" placeholder="Search agents or transcripts" maxLength={150}
            className="pl-8" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
        </div>
        <Select value={agentId || 'all'} onValueChange={(value) => { setAgentId(value === 'all' ? '' : value); setPage(1); }}>
          <SelectTrigger aria-label="Filter by agent" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All agents</SelectItem>
            {agents.data?.map(({ id, name }) => <SelectItem key={id} value={id}>{name || id}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(value) => { setSort(value); setPage(1); }}>
          <SelectTrigger aria-label="Sort conversations" className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
            <SelectItem value="agent_asc">Agent A–Z</SelectItem>
            <SelectItem value="agent_desc">Agent Z–A</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {agents.isError && <p role="alert" className="mb-3 text-sm text-destructive">Couldn’t load agent filters. Use Refresh to try again.</p>}
      {history.isPending && <p role="status" className="text-sm">Loading conversations…</p>}
      {history.isError && <p role="alert" className="text-sm text-destructive">{history.error.message}</p>}
      {history.data?.items.length === 0 && <Card><CardContent className="py-8 text-sm text-muted-foreground">{agentId || filters.search ? 'No conversations match your filters.' : 'Completed voice sessions will appear here.'}</CardContent></Card>}
      {Boolean(history.data?.items.length) && (
        <Card className="gap-0 py-0">
          <Table>
            <TableHeader>
              <TableRow>
                {['Session', 'Agent', 'Channel', 'Status', 'Avg. speech to reply', 'Avg. first answer token'].map((label) => <TableHead key={label}>{label}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.data.items.map((row) => (
                <TableRow key={row.id} className="cursor-pointer" onClick={(event) => openSession(event, row.id)}
                  data-state={drawerOpen && row.id === selected ? 'selected' : undefined}>
                  <TableCell><Button variant="link" aria-haspopup="dialog">{new Date(row.started_at).toLocaleString()}</Button></TableCell>
                  <TableCell>{row.agent_name || row.agent_id}</TableCell>
                  <TableCell>{row.channel === 'twilio' ? 'Phone' : 'Browser'}</TableCell>
                  <TableCell className="capitalize">{row.status}</TableCell>
                  <TableCell className="tabular-nums">{duration(row.summary.avg_response_ms)}</TableCell>
                  <TableCell className="tabular-nums">{duration(row.summary.avg_first_answer_token_ms)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
      {(history.data || page > 1) && (
        <Card className="mt-3 gap-0 py-0 shadow-none">
          <TablePagination page={page} pageSize={pageSize} total={history.data?.total} loading={history.isFetching}
            onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </Card>
      )}
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="right"
          className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-none data-[side=right]:md:w-1/2 data-[side=right]:data-open:slide-in-from-right-full data-[side=right]:data-closed:slide-out-to-right-full motion-reduce:animate-none"
          onCloseAutoFocus={(event) => { event.preventDefault(); returnFocus.current?.focus(); }}>
          <SheetHeader className="shrink-0 border-b pr-12">
            <SheetTitle>Conversation details</SheetTitle>
            <SheetDescription>Transcript, metrics, and agent configuration.</SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {selected && <SessionDetail key={selected} id={selected} />}
          </div>
        </SheetContent>
      </Sheet>
    </AppLayout>
  );
}
