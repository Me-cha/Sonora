import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { conversationApi } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TopAgents } from './TopAgents';
import { duration, number } from '@/pages/analytics/format';

const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const dateLabel = (date) => shortDate.format(new Date(`${date}T00:00:00Z`));

function ActivityChart({ dates, max, selected, onSelect }) {
  const active = dates.find((item) => item.date === selected) ?? dates.at(-1);
  return (
    <figure data-picture className="space-y-3" aria-label="Recorded sessions by date">
      <figcaption aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
        <strong className="text-foreground">{dateLabel(active.date)} · {active.browser + active.phone} sessions</strong>
        <span>{active.browser} browser · {active.phone} phone</span>
      </figcaption>
      <div className="flex gap-2.5">
        <div aria-hidden="true" className="flex flex-col justify-between pb-1 text-[11px] tabular-nums text-muted-foreground"><span>{max}</span><span>0</span></div>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            <span className="border-t border-dashed" /><span className="border-t border-dashed" /><span className="border-t" />
          </div>
          <ol className="relative flex h-36 items-end sm:h-52 gap-0.5 sm:gap-1" aria-label="Choose a date to inspect">
            {dates.map((item) => {
              const count = item.browser + item.phone;
              return (
                <li key={item.date} className="h-full min-w-0 flex-1">
                  <button type="button" aria-label={`${dateLabel(item.date)}, ${item.browser} browser, ${item.phone} phone`}
                    aria-pressed={active.date === item.date} onClick={() => onSelect(item.date)}
                    className="flex h-full w-full flex-col items-center justify-end rounded-md px-px hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-primary/10 sm:px-0.5">
                    <span aria-hidden="true" className="flex w-full max-w-12 flex-col overflow-hidden rounded-t-sm"
                      style={{ height: count ? `${count / max * 100}%` : '2px' }}>
                      <span className="bg-chart-2" style={{ flexGrow: item.phone }} />
                      <span className={count ? 'bg-primary' : 'h-full bg-border'} style={{ flexGrow: item.browser }} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div aria-hidden="true" className="ml-5 flex justify-between text-xs text-muted-foreground">
        <span>{dateLabel(dates[0].date)}</span><span>{dateLabel(dates.at(-1).date)}</span>
      </div>
    </figure>
  );
}

function ChannelMix({ browser, phone }) {
  const total = browser + phone;
  const share = total ? Math.round(browser / total * 100) : 0;
  return (
    <Card className="gap-3 py-4 shadow-none">
      <CardHeader><CardTitle>Session mix</CardTitle><p className="text-xs text-muted-foreground">Browser tests and phone sessions</p></CardHeader>
      <CardContent>
        <figure data-picture aria-label="Share of sessions by channel" className="flex flex-wrap items-center gap-5">
          <div aria-hidden="true" className="relative grid size-24 shrink-0 place-items-center rounded-full"
            style={{ background: total ? `conic-gradient(var(--primary) 0 ${browser / total * 100}%, var(--chart-2) 0)` : 'var(--muted)' }}>
            <div className="grid size-[4.5rem] place-content-center rounded-full bg-card text-center">
              <span className="text-2xl font-semibold tabular-nums">{number.format(total)}</span>
              <span className="text-xs text-muted-foreground">sessions</span>
            </div>
          </div>
          <dl className="min-w-32 flex-1 space-y-3 text-sm">
            {[['Browser', browser, share, 'bg-primary'], ['Phone', phone, total ? 100 - share : 0, 'bg-chart-2']].map(([name, count, percent, color]) => (
              <div className="flex items-center justify-between gap-3" key={name}>
                <dt className="flex items-center gap-2"><span aria-hidden="true" className={`size-2 rounded-full ${color}`} />{name}</dt>
                <dd className="text-xs tabular-nums text-muted-foreground">{count} · {percent}%</dd>
              </div>
            ))}
          </dl>
        </figure>
      </CardContent>
    </Card>
  );
}

export function DashboardOverview({ days, agentCount, liveCount, agentsLoading }) {
  const [selectedDate, setSelectedDate] = useState(null);
  const overview = useQuery({
    queryKey: ['conversations', 'overview', days],
    queryFn: ({ signal }) => conversationApi.overview(days, signal),
  });
  const activity = useQuery({
    queryKey: ['conversations', 'activity', days],
    queryFn: ({ signal }) => conversationApi.activity(days, signal),
  });
  const stats = overview.data;
  const dates = activity.data?.items ?? [];
  const total = dates.reduce((sum, item) => ({ browser: sum.browser + item.browser, phone: sum.phone + item.phone }), { browser: 0, phone: 0 });
  const max = Math.max(1, ...dates.map((item) => item.browser + item.phone));
  const metrics = [
    ['Saved agents', agentsLoading ? '—' : number.format(agentCount), agentsLoading ? 'Agent count unavailable' : `${liveCount} live now`],
    ['Recorded sessions', stats ? number.format(stats.sessions) : '—', 'Browser tests and phone sessions'],
    ['Avg. speech to reply', duration(stats?.avg_response_ms), stats ? `${stats.response_samples} measured replies` : '—'],
    ['Avg. first answer token', duration(stats?.avg_first_answer_token_ms), stats ? `${stats.first_answer_token_samples} measured replies` : '—'],
  ];

  return (
    <section aria-label="Workspace overview" className="mb-5 space-y-4">
      {overview.isError && <p role="alert" className="text-sm text-destructive">Overview metrics couldn’t load. <Button variant="link" onClick={() => overview.refetch()}>Retry</Button></p>}
      <Card className="gap-0 py-0 shadow-none">
        <dl className="grid grid-cols-2 xl:grid-cols-4">
          {metrics.map(([label, value, detail], index) => (
            <div key={label} className={`p-4 sm:p-5 ${index % 2 === 1 ? 'border-l' : ''} ${index >= 2 ? 'border-t xl:border-t-0' : ''} ${index === 2 ? 'xl:border-l' : ''}`}>
              <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
              <dd className="mt-1.5 text-2xl font-semibold tabular-nums">{value}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <Card className="shadow-none">
          <CardHeader className="flex flex-wrap items-start justify-between gap-3">
            <div><CardTitle>Daily session activity</CardTitle><p className="mt-1 text-xs text-muted-foreground">Session start dates in UTC</p></div>
            <Button asChild variant="outline" size="sm"><Link to="/analytics">View sessions</Link></Button>
          </CardHeader>
          <CardContent>
            {activity.isError ? <p role="alert" className="text-sm text-destructive">Activity couldn’t load. <Button variant="link" onClick={() => activity.refetch()}>Retry</Button></p>
              : activity.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading activity…</p>
              : dates.length ? <ActivityChart dates={dates} max={max} selected={selectedDate} onSelect={setSelectedDate} />
              : <p className="text-sm text-muted-foreground">No activity in this date range.</p>}
          </CardContent>
        </Card>
        <div className="grid gap-4">
          {activity.isSuccess && <ChannelMix browser={total.browser} phone={total.phone} />}
          <TopAgents days={days} />
        </div>
      </div>
    </section>
  );
}
