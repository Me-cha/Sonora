import { Badge } from '@/components/ui/badge';

const labels = {
  running: 'Live',
  starting: 'Starting',
  failed: 'Attention',
  stopped: 'Stopped',
  stored: 'Saved',
};

export function AgentStatusBadge({ status = 'stored' }) {
  const variant = status === 'running'
    ? 'default'
    : status === 'failed'
      ? 'destructive'
      : status === 'starting'
        ? 'secondary'
        : 'outline';
  return <Badge variant={variant} className="font-medium">{labels[status] || status}</Badge>;
}
