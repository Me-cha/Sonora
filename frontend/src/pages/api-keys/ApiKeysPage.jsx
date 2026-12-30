import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { PageHeading } from '@/components/shared/PageHeading';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const sections = [
  ['llm', 'LLM', 'Language models'],
  ['stt', 'STT', 'Speech to text'],
  ['tts', 'TTS', 'Text to speech'],
  ['sts', 'STS', 'Speech to speech'],
];

function groupByKey(entries) {
  const keys = new Map();
  for (const entry of entries) {
    const row = keys.get(entry.key) ?? { key: entry.key, configured: entry.configured, providers: new Set() };
    row.providers.add(entry.provider);
    keys.set(entry.key, row);
  }
  return [...keys.values()].sort((a, b) => a.key.localeCompare(b.key));
}

function KeySection({ title, description, entries, empty }) {
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </CardHeader>
      <CardContent>
        {entries.length ? (
          <ul className="divide-y">
            {entries.map(({ key, configured, providers }) => (
              <li key={key} className="flex flex-wrap items-start justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <code className="break-all text-xs font-medium text-foreground">{key}</code>
                  <p className="mt-1 text-xs text-muted-foreground">{[...providers].join(' · ')}</p>
                </div>
                <Badge variant={configured ? 'secondary' : 'outline'}>{configured ? 'Configured' : 'Not configured'}</Badge>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">{empty}</p>}
      </CardContent>
    </Card>
  );
}

export function ApiKeysPage() {
  const [provider, setProvider] = useState('all');
  const query = useQuery({
    queryKey: queryKeys.providers,
    queryFn: async ({ signal }) => (await agentApi.providers({ signal })).data,
    staleTime: 300_000,
  });
  const entries = sections.flatMap(([kind]) => Object.entries(query.data?.readiness?.[kind] ?? {})
    .filter(([, info]) => info.credential_env)
    .map(([name, info]) => ({ kind, provider: name, key: info.credential_env, configured: info.configured === true })));
  const providers = [...new Set(entries.map((entry) => entry.provider))].sort();
  const filtered = entries.filter((entry) => provider === 'all' || entry.provider === provider);

  return (
    <AppLayout>
      <PageHeading title="API keys" description={<>Check which credentials Sonora has loaded from <code>backend/.env</code>.</>}
        action={<Button variant="outline" disabled={query.isFetching} onClick={() => query.refetch()}>Refresh</Button>} />
      {query.isPending && <p role="status" className="text-sm text-muted-foreground">Checking keys…</p>}
      {query.isError && <p role="alert" className="text-sm text-destructive">{query.error.message}</p>}
      {query.isSuccess && (
        <div className="space-y-4">
          <Select value={provider} onValueChange={setProvider}>
            <SelectTrigger aria-label="Filter by provider"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All providers</SelectItem>
              {providers.map((name) => <SelectItem value={name} key={name}>{name}</SelectItem>)}
            </SelectContent>
          </Select>
          <KeySection title="Available" entries={groupByKey(filtered.filter((entry) => entry.configured))}
            empty="No configured keys match this filter." />
          <div className="grid gap-4 lg:grid-cols-2">
            {sections.map(([kind, title, description]) => (
              <KeySection key={kind} title={title} description={description} entries={groupByKey(filtered.filter((entry) => entry.kind === kind))}
                empty="No keys match this provider in this section." />
            ))}
          </div>
        </div>
      )}
    </AppLayout>
  );
}
