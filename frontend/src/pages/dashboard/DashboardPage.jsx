import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { AppLayout } from '@/components/layout/AppLayout';
import { PageHeading } from '@/components/shared/PageHeading';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DashboardOverview } from './DashboardOverview';

export function DashboardPage() {
  const [days, setDays] = useState(7);
  const agents = useQuery({
    queryKey: queryKeys.agents,
    queryFn: async ({ signal }) => (await agentApi.list({ signal })).data?.agents || {},
  });
  const values = Object.values(agents.data ?? {});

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

    </AppLayout>
  );
}
