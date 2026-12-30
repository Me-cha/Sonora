import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'radix-ui';
import { duration, number } from './format';
import { conversationApi } from '@/api/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const seconds = (value) => value == null ? '—' : duration(value * 1000);
const dateTime = (value) => value ? new Date(value).toLocaleString() : '—';
const serviceNames = { stt: 'Speech recognition', llm: 'Language model', tts: 'Speech synthesis', sts: 'Realtime voice' };
const labels = {
  ttfb: 'Time to first byte', ttfat: 'Time to first answer token', ttfa: 'Time to first audio',
  cache_read_input_tokens: 'Cached input tokens read', cache_creation_input_tokens: 'Input tokens written to cache',
  cache_read_input_audio_tokens: 'Cached input audio tokens read', e2e_processing_time_ms: 'Processing time',
  voice_id: 'Voice', max_tokens: 'Max tokens', sample_rate: 'Sample rate',
};

function label(key) {
  return labels[key] ?? key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (first) => first.toUpperCase());
}

function display(value, key) {
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value !== 'number') return String(value);
  if (key?.endsWith('_ms')) return duration(value);
  if (key?.endsWith('_seconds') || ['ttfb', 'ttfat', 'ttfa', 'thinking_time', 'leading_silence'].includes(key)) return seconds(value);
  if (key === 'probability') return `${number.format(value * 100)}%`;
  if (key === 'sample_rate') return `${number.format(value)} Hz`;
  return number.format(value);
}

function fields(object, prefix = '') {
  return Object.entries(object ?? {}).flatMap(([key, value]) => {
    const name = prefix ? `${prefix} · ${label(key)}` : label(key);
    if (value == null) return [];
    if (typeof value === 'object') return fields(value, name);
    return [[name, display(value, key)]];
  });
}

function FieldList({ entries }) {
  return (
    <dl className="divide-y">
      {entries.map(([name, value]) => (
        <div key={name} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-3 py-2 text-sm">
          <dt className="text-muted-foreground">{name}</dt>
          <dd className="min-w-0 break-words text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Transcript({ messages }) {
  if (!messages.length) return <p className="text-sm text-muted-foreground">No transcript was captured.</p>;
  return (
    <ol className="space-y-3">
      {messages.map((entry, index) => (
        <li key={index} className="rounded-lg border p-3 text-sm">
          <div className="mb-1 flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
            <span className="font-medium">
              {entry.role === 'agent' ? 'Agent' : 'You'}
              {entry.source === 'chat' && ' · Typed'}
              {entry.interrupted && ' · Interrupted'}
            </span>
            {entry.at && <time dateTime={entry.at}>{new Date(entry.at).toLocaleTimeString()}</time>}
          </div>
          <p className="whitespace-pre-wrap break-words">{entry.text}</p>
        </li>
      ))}
    </ol>
  );
}

const metricNames = {
  TTFB: 'Time to first byte', TTFAT: 'Time to first answer token', TTFA: 'Time to first audio',
  Processing: 'Processing time', TextAggregation: 'Text aggregation time',
  LLMUsage: 'Model token usage', STTUsage: 'Speech recognition usage', TTSUsage: 'Speech synthesis usage',
  Turn: 'Turn detection',
};

function metricValues(metric, kind) {
  const { kind: _kind, processor: _processor, model: _model, at: _at, value, ...details } = metric;
  const rows = fields(details);
  if (value != null && typeof value === 'object') return [...fields(value), ...rows];
  if (value == null) return rows;
  if (['TTFB', 'Processing', 'TextAggregation'].includes(kind)) return [['Time', seconds(value)], ...rows];
  return [[kind === 'TTSUsage' ? 'Characters' : 'Value', display(value)], ...rows];
}

function Metrics({ data }) {
  const response = data.response_times_ms ?? [];
  const token = data.first_answer_token_times_ms ?? [];
  const sampleLists = [
    ['Speech to reply samples', response],
    ['Time to first answer token samples', token],
    ['First text chunk samples', data.first_text_times_ms ?? []],
  ].filter(([, samples]) => samples.length);
  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">Speech to reply measures the pause between the end of your speech and the agent’s reply. First answer token measures when the model starts returning its answer. A dash means the session has no measurement.</p>
      {sampleLists.map(([name, samples]) => (
        <section key={name} className="rounded-lg border px-3 py-2">
          <h3 className="text-sm font-medium">{name}</h3>
          <FieldList entries={samples.map((value, index) => [`Sample ${index + 1}`, duration(value)])} />
        </section>
      ))}
      {Boolean(data.metrics?.length) && (
        <section>
          <h3 className="mb-2 text-sm font-medium">Service measurements</h3>
          <div className="rounded-lg border">
            <Table>
              <TableHeader><TableRow><TableHead>Time</TableHead><TableHead>Measurement</TableHead><TableHead>Result</TableHead></TableRow></TableHeader>
              <TableBody>
                {data.metrics.map((metric, index) => {
                  const kind = metric.kind.replace(/MetricsData$/, '');
                  return (
                    <TableRow key={index}>
                      <TableCell className="align-top text-muted-foreground">{new Date(metric.at).toLocaleTimeString()}</TableCell>
                      <TableCell className="whitespace-normal align-top">
                        <div className="font-medium">{metricNames[kind] ?? label(kind)}</div>
                        <div className="break-words text-xs text-muted-foreground">{[metric.processor, metric.model].filter(Boolean).join(' · ')}</div>
                      </TableCell>
                      <TableCell className="whitespace-normal align-top">
                        <dl className="space-y-1 text-xs">
                          {metricValues(metric, kind).map(([name, value]) => (
                            <div key={name} className="flex flex-wrap gap-x-2"><dt className="text-muted-foreground">{name}</dt><dd>{value}</dd></div>
                          ))}
                        </dl>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>
      )}
      {!sampleLists.length && !data.metrics?.length && <p className="text-sm text-muted-foreground">No detailed metrics were captured.</p>}
    </div>
  );
}

function Configuration({ data }) {
  const config = data.config ?? {};
  return (
    <div className="space-y-4">
      <section className="rounded-lg border px-3 py-2">
        <h3 className="text-sm font-medium">Session and agent</h3>
        <FieldList entries={[
          ['Agent ID', data.agent_id], ['Session ID', data.id], ['Started', dateTime(data.started_at)],
          ['Ended', dateTime(data.ended_at)], ['Pipeline', config.pipeline_type ? label(config.pipeline_type.replaceAll('-', '_')) : '—'],
          ...(config.description ? [['Description', config.description]] : []),
          ...(data.call_sid ? [['Twilio Call SID', data.call_sid]] : []),
          ...fields(config.transport, 'Saved transport'),
        ]} />
      </section>
      {Object.entries(serviceNames).map(([key, name]) => {
        const service = config[key];
        if (!service) return null;
        const settings = { ...service.params, ...data.effective_services?.[key] };
        return (
          <section key={key} className="rounded-lg border px-3 py-2">
            <h3 className="text-sm font-medium">{name}</h3>
            <FieldList entries={[['Provider', service.provider], ...fields(settings)]} />
          </section>
        );
      })}
      {config.system_prompt && (
        <section className="rounded-lg border p-3">
          <h3 className="mb-2 text-sm font-medium">System prompt</h3>
          <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{config.system_prompt}</p>
        </section>
      )}
    </div>
  );
}

export function SessionDetail({ id }) {
  const { data, isPending, error } = useQuery({
    queryKey: ['conversations', 'detail', id],
    queryFn: ({ signal }) => conversationApi.get(id, signal),
  });

  if (isPending) return <p role="status" className="py-4 text-sm">Loading session…</p>;
  if (error) return <p role="alert" className="py-4 text-sm text-destructive">{error.message}</p>;

  const stats = [
    ['Duration', duration(data.summary.duration_ms)],
    ['Avg. speech to reply', duration(data.summary.avg_response_ms)],
    ['Avg. first answer token', duration(data.summary.avg_first_answer_token_ms)],
    ['Avg. LLM time to first byte', duration(data.summary.avg_llm_ttfb_ms)],
    ['Connection to first audio', duration(data.summary.first_response_audio_ms)],
    ['Messages', data.summary.message_count],
    ['Pipeline errors', data.summary.error_count],
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>{data.agent_name || data.agent_id}</CardTitle>
          <p className="text-sm text-muted-foreground">
            {data.channel === 'twilio' ? 'Phone call' : 'Browser test'} · {dateTime(data.started_at)} · {data.status}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.error && <p className="text-sm text-destructive">{data.error}</p>}
          <dl className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            {stats.map(([name, value]) => (
              <div key={name} className="rounded-lg border p-3">
                <dt className="text-xs text-muted-foreground">{name}</dt>
                <dd className="mt-1 font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
      <Tabs.Root defaultValue="transcript">
        <Tabs.List aria-label="Conversation data" className="mb-4 flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {['Transcript', 'Metrics', 'Configuration'].map((tab) => (
            <Tabs.Trigger key={tab} value={tab.toLowerCase()} className="rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm">
              {tab}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        <Tabs.Content value="transcript"><Transcript messages={data.transcript ?? []} /></Tabs.Content>
        <Tabs.Content value="metrics"><Metrics data={data} /></Tabs.Content>
        <Tabs.Content value="configuration"><Configuration data={data} /></Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
