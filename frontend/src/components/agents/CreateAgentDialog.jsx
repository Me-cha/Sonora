import { AudioLines, CalendarClock, Headset, LoaderCircle, Sparkles, Target } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

const templateIcons = {
  support: Headset,
  appointments: CalendarClock,
  lead_qualifier: Target,
  concierge: AudioLines,
};

export function CreateAgentDialog({ open, onOpenChange, onCreated, children }) {
  const queryClient = useQueryClient();
  const templatesQuery = useQuery({
    queryKey: queryKeys.templates,
    queryFn: async ({ signal }) => {
      const templates = (await agentApi.templates({ signal })).data?.templates;
      if (!Array.isArray(templates) || templates.length !== 4) {
        throw new Error('The backend template API is outdated. Restart the backend and reopen this dialog.');
      }
      return templates;
    },
    enabled: open,
    staleTime: 0,
  });
  const templates = templatesQuery.data ?? [];
  const createMutation = useMutation({
    mutationFn: (config) => agentApi.create(config),
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: queryKeys.agents }),
  });

  function handleOpenChange(nextOpen) {
    if (!nextOpen) createMutation.reset();
    onOpenChange(nextOpen);
  }

  async function createFromTemplate(template) {
    const config = template.config;
    try {
      const response = await createMutation.mutateAsync(config);
      onCreated(response.agent_id);
    } catch { /* The creation error is shown in the dialog. */ }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Start with an agent</DialogTitle>
          <DialogDescription>Choose a purpose. We’ll create a starter configuration you can customize in its workspace.</DialogDescription>
        </DialogHeader>
        {open && templatesQuery.isPending ? <div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 4 }, (_, index) => <Card key={index} className="h-32 animate-pulse bg-muted/50 shadow-none" />)}</div> : templatesQuery.isError ? <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">Couldn’t load agent templates: {templatesQuery.error.message}</p> : templates.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {templates.map((template) => {
              const Icon = templateIcons[template.id] || Sparkles;
              const pipeline = template.config.pipeline_type === 'speech-to-speech'
                ? 'Realtime speech'
                : `${template.config.stt?.provider} · ${template.config.llm?.provider} · ${template.config.tts?.provider}`;
              return (
                <button key={template.id} type="button" disabled={createMutation.isPending} onClick={() => createFromTemplate(template)} className="text-left disabled:cursor-wait disabled:opacity-60">
                  <Card className="h-full gap-3 p-4 shadow-none transition-colors hover:border-primary/50 hover:bg-muted/30">
                    <span className="flex items-center justify-between"><span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>{createMutation.isPending && createMutation.variables?.name === template.config.name && <LoaderCircle className="size-4 animate-spin text-muted-foreground" />}</span>
                    <span className="block"><span className="block text-sm font-semibold">{template.name}</span><span className="mt-1 block min-h-10 text-xs leading-relaxed text-muted-foreground">{template.description}</span></span>
                    <span className="block border-t pt-2 text-[11px] text-muted-foreground">{pipeline}</span>
                  </Card>
                </button>
              );
            })}
          </div>
        ) : <p className="rounded-lg border bg-muted/30 p-4 text-sm text-muted-foreground">No agent templates are available. Check that the backend is running the latest version.</p>}
        {createMutation.error && <p role="alert" className="text-sm text-destructive">Couldn’t create agent: {createMutation.error.message}</p>}
        <div className="flex justify-end"><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button></div>
      </DialogContent>
    </Dialog>
  );
}
