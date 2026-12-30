import { CircleCheck, CircleX, KeyRound, ShieldCheck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { PageHeading } from '@/components/shared/PageHeading';
import { AppLayout } from '@/components/layout/AppLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const labels = { stt: 'Speech recognition', llm: 'Language models', tts: 'Voice synthesis', sts: 'Realtime speech' };

export function ProvidersPage() {
  const query = useQuery({
    queryKey: queryKeys.providers,
    queryFn: async ({ signal }) => (await agentApi.providers({ signal })).data,
    staleTime: 300_000,
  });
  const data = query.data;

  return (
    <AppLayout>
      <PageHeading eyebrow="WORKSPACE · SETUP" title="Providers" description="Check which services are available to your local voice agents." />
      <Card className="mb-5 border-primary/15 bg-primary/[0.035] shadow-none">
        <CardContent className="flex gap-3 p-4 sm:p-5"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><ShieldCheck className="size-4" /></span><div><p className="text-sm font-medium">Keys stay on the backend</p><p className="mt-1 text-sm text-muted-foreground">Set credentials in <code className="rounded bg-muted px-1.5 py-0.5 text-xs">backend/.env</code>, then restart the local service. They are never returned to this page.</p></div></CardContent>
      </Card>
      {query.isError ? <Card className="border-destructive/30 shadow-none"><CardContent className="p-5"><p className="font-medium">Couldn’t read provider readiness</p><p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p></CardContent></Card> : !data ? <div className="grid gap-3 md:grid-cols-2">{[1, 2, 3, 4].map((value) => <Skeleton key={value} className="h-48 rounded-xl" />)}</div> : (
        <div className="grid gap-3 md:grid-cols-2">
          {Object.entries(data.providers || {}).filter(([kind]) => kind !== 'transport').map(([kind, names]) => (
            <Card key={kind} className="shadow-none">
              <CardHeader className="pb-3"><CardTitle className="text-sm">{labels[kind] || kind}</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {names.map((name) => {
                  const readiness = data.readiness?.[kind]?.[name];
                  const configured = readiness?.configured !== false;
                  const Icon = configured ? CircleCheck : CircleX;
                  return <div key={name} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2.5"><Icon className={`size-4 ${configured ? 'text-emerald-600' : 'text-muted-foreground'}`} /><span className="text-sm font-medium">{name}</span><span className="ml-auto text-xs text-muted-foreground">{configured ? 'Ready' : 'Needs key'}</span>{!configured && <span className="flex w-full items-center gap-1.5 pl-7 text-xs text-muted-foreground"><KeyRound className="size-3" />{readiness?.credential_env || 'Set provider key in backend/.env'}</span>}</div>;
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppLayout>
  );
}
