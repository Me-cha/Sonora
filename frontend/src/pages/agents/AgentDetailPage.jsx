import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, AudioLines, Cpu, Ellipsis, Headphones, Info, LoaderCircle, Mic2, Save, Settings2, Trash2, UserRoundPen, Volume2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { useVoiceSession } from '@/hooks/useVoiceSession';
import { AppLayout } from '@/components/layout/AppLayout';
import { AgentStatusBadge } from '@/components/shared/AgentStatusBadge';
import { PageHeading } from '@/components/shared/PageHeading';
import { ServiceConfigCard } from '@/components/agents/ServiceConfigCard';
import { VoiceTestPanel } from '@/components/agents/VoiceTestPanel';
import { CallAgentDialog } from '@/components/agents/CallAgentDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

const defaultServices = {
  stt: { provider: 'Deepgram', params: {} },
  llm: { provider: 'OpenAI', params: {} },
  tts: { provider: 'OpenAI', params: {} },
};

const serviceInfo = {
  stt: { title: 'Speech recognition', Icon: Headphones },
  llm: { title: 'Language model', Icon: Cpu },
  tts: { title: 'Voice synthesis', Icon: Volume2 },
  sts: { title: 'Realtime speech', Icon: Mic2 },
};

function chainValues(config) {
  return {
    pipeline_type: config.pipeline_type,
    stt: config.stt,
    llm: config.llm,
    tts: config.tts,
    sts: config.sts,
    transport: config.transport,
  };
}

function ProviderTile({ service, config, onClick }) {
  const { title, Icon } = serviceInfo[service];
  return (
    <button type="button" onClick={onClick} className="flex w-full min-w-0 items-center gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted"><Icon className="size-4 text-muted-foreground" /></span>
      <span className="min-w-0 flex-1"><span className="block text-[11px] text-muted-foreground">{title}</span><span className="block truncate text-sm font-medium">{config?.provider || 'Not configured'}</span></span>
      <Settings2 className="size-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

export function AgentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [nameDraft, setNameDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [promptDraft, setPromptDraft] = useState('');
  const [chainDraft, setChainDraft] = useState(null);
  const [selectedService, setSelectedService] = useState(null);
  const [testOpen, setTestOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const hydratedAgentId = useRef(null);
  const query = useQuery({ queryKey: queryKeys.agent(id), queryFn: async ({ signal }) => (await agentApi.get(id, { signal })).data });
  const providerQuery = useQuery({ queryKey: queryKeys.providers, queryFn: async ({ signal }) => (await agentApi.providers({ signal })).data, staleTime: 300_000 });
  const session = useVoiceSession(id);
  const record = query.data;
  const config = record?.config;

  useEffect(() => {
    if (!config || hydratedAgentId.current === id) return;
    hydratedAgentId.current = id;
    setNameDraft(config.name || '');
    setDescriptionDraft(config.description || '');
    setPromptDraft(config.system_prompt || '');
    setChainDraft(chainValues(config));
  // Individual saves must not replace unsaved edits in the other sections.
  }, [config, id]);

  const currentChain = chainDraft || (config ? chainValues(config) : null);
  const identityDirty = Boolean(config && nameDraft !== (config.name || ''));
  const descriptionDirty = Boolean(config && descriptionDraft !== (config.description || ''));
  const metadataDirty = identityDirty || descriptionDirty;
  const promptDirty = Boolean(config && promptDraft !== (config.system_prompt || ''));
  const chainDirty = Boolean(config && currentChain && JSON.stringify(chainValues(currentChain)) !== JSON.stringify(chainValues(config)));
  const isDirty = metadataDirty || promptDirty || chainDirty;
  const chainServices = currentChain?.pipeline_type === 'speech-to-speech' ? ['sts'] : ['stt', 'llm', 'tts'];
  const saveMutation = useMutation({
    mutationFn: (update) => agentApi.update(id, update),
    onSuccess: async (response) => {
      if (response.data) queryClient.setQueryData(queryKeys.agent(id), response.data);
      await queryClient.invalidateQueries({ queryKey: queryKeys.agents });
    },
  });
  const deleteMutation = useMutation({
    mutationFn: () => agentApi.remove(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.agents });
      queryClient.removeQueries({ queryKey: queryKeys.agent(id) });
      navigate('/agents');
    },
  });

  const blockedBySession = record?.status === 'running' || session.state === 'connected';

  async function saveSection(update, afterSave) {
    if (blockedBySession) return;
    try {
      const response = await saveMutation.mutateAsync(update);
      afterSave(response.data?.config);
    } catch { /* The mutation error is shown next to the save controls. */ }
  }

  function choosePipeline(type) {
    const current = chainDraft || chainValues(config);
    const next = type === 'speech-to-speech'
      ? { ...current, pipeline_type: type, stt: null, llm: null, tts: null, sts: current.sts || { provider: 'OpenAIRealtime', params: { voice: 'alloy' } } }
      : { ...current, pipeline_type: type, sts: null, ...Object.fromEntries(['stt', 'llm', 'tts'].map((service) => [service, current[service] || defaultServices[service]])) };
    setChainDraft(next);
    setSelectedService(type === 'speech-to-speech' ? 'sts' : 'stt');
  }

  function changeProvider(kind, provider) {
    setChainDraft((current) => {
      const previous = current[kind];
      const elevenLabsProviders = ['ElevenLabs', 'ElevenLabs Dialogue'];
      const params = {};
      if (kind === 'tts' && elevenLabsProviders.includes(previous?.provider) && elevenLabsProviders.includes(provider)) {
        for (const field of ['voice_id', 'language']) {
          if (previous.params?.[field]) params[field] = previous.params[field];
        }
      }
      return { ...current, [kind]: { provider, params } };
    });
  }

  function updateService(service, field, value) {
    setChainDraft((current) => {
      const params = { ...current[service]?.params };
      if (value == null) delete params[field];
      else params[field] = value;
      return { ...current, [service]: { ...current[service], params } };
    });
  }

  async function saveMetadata() {
    const name = nameDraft.trim();
    await saveSection({ name, description: descriptionDraft.trim() }, (saved) => {
      setNameDraft(saved?.name || name);
      setDescriptionDraft(saved?.description || descriptionDraft.trim());
      setMetadataOpen(false);
    });
  }

  async function savePrompt() {
    await saveSection({ system_prompt: promptDraft }, (saved) => setPromptDraft(saved?.system_prompt ?? promptDraft));
  }

  async function saveChain() {
    const { pipeline_type, stt, llm, tts, sts, transport } = chainDraft;
    await saveSection({ pipeline_type, stt, llm, tts, sts, transport }, (saved) => {
      if (saved) setChainDraft(chainValues(saved));
      setSelectedService(null);
    });
  }

  async function deleteAgent() {
    setConfirmDelete(false);
    await session.disconnect();
    try { await deleteMutation.mutateAsync(); } catch { /* The mutation error is shown in the header. */ }
  }

  function closeTestPanel() {
    if (['starting', 'connecting', 'disconnecting'].includes(session.state)) return;
    setTestOpen(false);
    if (session.state === 'connected') void session.stop();
  }

  if (query.isLoading) return <AppLayout><Skeleton className="mb-5 h-8 w-24" /><Skeleton className="mb-8 h-20 w-full" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-[420px] rounded-xl" /><Skeleton className="h-[420px] rounded-xl" /></div></AppLayout>;
  if (query.isError) return <AppLayout><Button asChild variant="ghost" size="sm" className="mb-4 -ml-2"><Link to="/agents"><ArrowLeft />All agents</Link></Button><Card className="border-destructive/30 shadow-none"><CardContent className="p-5"><h1 className="font-semibold">Couldn’t open this agent</h1><p className="mt-1 text-sm text-muted-foreground">{query.error.message}</p></CardContent></Card></AppLayout>;

  const isRealtime = currentChain.pipeline_type === 'speech-to-speech';
  const saveError = saveMutation.error?.message;

  return (
    <AppLayout>
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-2"><Link to="/agents"><ArrowLeft />All agents</Link></Button>
      <PageHeading
        eyebrow="AGENT · WORKSPACE"
        title={config.name || id}
        description={config.description?.trim()}
        action={<DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline">Actions<Ellipsis /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => setMetadataOpen(true)}><UserRoundPen />Agent Metadata</DropdownMenuItem><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => setConfirmDelete(true)}><Trash2 />Delete agent</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
      />

      {(saveError && !selectedService && !metadataOpen || blockedBySession) && <div className="mb-4 space-y-2">{saveError && !selectedService && !metadataOpen && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{saveError}</p>}{blockedBySession && <p role="status" className="text-xs text-muted-foreground">Stop the live test before saving changes.</p>}</div>}

      <Dialog open={metadataOpen} onOpenChange={setMetadataOpen}><DialogContent><DialogHeader><DialogTitle>Agent metadata</DialogTitle><DialogDescription>Update the name and short description shown for this agent.</DialogDescription></DialogHeader><div className="space-y-4 py-1"><div className="space-y-1.5"><Label htmlFor="metadata-name">Agent name</Label><Input id="metadata-name" maxLength={200} value={nameDraft} onChange={(event) => setNameDraft(event.target.value)} /></div><div className="space-y-1.5"><Label htmlFor="metadata-description">Description</Label><Textarea id="metadata-description" maxLength={1000} rows={4} value={descriptionDraft} placeholder="What this agent is for" onChange={(event) => setDescriptionDraft(event.target.value)} /><p className="text-right text-xs text-muted-foreground">{descriptionDraft.length} / 1,000</p></div></div>{saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}<DialogFooter><Button variant="outline" onClick={() => { setNameDraft(config.name || ''); setDescriptionDraft(config.description || ''); setMetadataOpen(false); }}>Cancel</Button><Button disabled={!metadataDirty || blockedBySession || saveMutation.isPending} onClick={saveMetadata}>{saveMutation.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}Save metadata</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}><DialogContent><DialogHeader><DialogTitle>Delete this agent?</DialogTitle><DialogDescription>This removes <span className="font-medium text-foreground">{nameDraft || id}</span> and its saved prompt from local storage. This can’t be undone.</DialogDescription></DialogHeader>{deleteMutation.error && <p role="alert" className="text-sm text-destructive">{deleteMutation.error.message}</p>}<DialogFooter><Button variant="outline" onClick={() => setConfirmDelete(false)}>Keep agent</Button><Button variant="destructive" disabled={deleteMutation.isPending} onClick={deleteAgent}><Trash2 />Delete agent</Button></DialogFooter></DialogContent></Dialog>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(340px,0.8fr)]">
        <div className="space-y-4">
          <Card className="shadow-none"><CardHeader className="pb-3"><CardTitle className="text-sm">System prompt</CardTitle><p className="text-xs text-muted-foreground">Define the agent’s role, behavior, and boundaries.</p></CardHeader><CardContent className="space-y-3"><div className="flex items-center justify-between gap-3"><Label htmlFor="system-prompt">Instructions</Label><span className="text-xs text-muted-foreground">{promptDraft.length.toLocaleString()} / 50,000</span></div><Textarea id="system-prompt" rows={13} maxLength={50_000} value={promptDraft} className="field-sizing-fixed h-72 min-h-64 max-h-[min(60vh,32rem)] resize-y overflow-y-auto leading-relaxed" onChange={(event) => setPromptDraft(event.target.value)} /><div className="flex items-center justify-between gap-3"><span className="text-xs text-muted-foreground">Prompt saves independently from identity and provider settings.</span><Button disabled={!promptDirty || blockedBySession || saveMutation.isPending} onClick={savePrompt}>{saveMutation.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}Save prompt</Button></div></CardContent></Card>
        </div>
        <div className="space-y-4">
          <Card className="shadow-none"><CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><AudioLines className="size-4 text-primary" />Agent status</CardTitle></CardHeader><CardContent className="space-y-3 text-sm"><div className="flex justify-between gap-3"><span className="text-muted-foreground">Status</span><span className="flex items-center gap-1.5"><AgentStatusBadge status={record.status} />{record.last_error && <Dialog><DialogTrigger asChild><Button variant="ghost" size="icon-sm" aria-label="View last session error"><Info className="size-4 text-muted-foreground" /></Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Last session error</DialogTitle><DialogDescription>The exact error reported by the voice runtime.</DialogDescription></DialogHeader><pre className="whitespace-pre-wrap break-words rounded-lg border bg-muted/40 p-3 font-mono text-xs">{record.last_error}</pre></DialogContent></Dialog>}</span></div><div className="flex justify-between gap-3"><span className="text-muted-foreground">Agent ID</span><code className="text-xs">{id}</code></div><div className="flex justify-between gap-3"><span className="text-muted-foreground">Transport</span><span>Local WebSocket</span></div><div className="flex justify-between gap-3"><span className="text-muted-foreground">Created</span><span className="text-xs">{new Date(record.created_at).toLocaleString()}</span></div></CardContent></Card>
          <Card className="shadow-none"><CardHeader className="gap-3 pb-3"><div className="flex items-center justify-between gap-3"><CardTitle className="text-sm">Provider chain</CardTitle><div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">{isRealtime ? 'Realtime' : 'Cascaded'}</span><Switch aria-label="Use realtime speech pipeline" checked={isRealtime} onCheckedChange={(checked) => choosePipeline(checked ? 'speech-to-speech' : 'cascaded')} /></div></div><p className="text-xs text-muted-foreground">Select a provider to configure it. Save changes in the side panel.</p></CardHeader><CardContent className="space-y-2">{chainServices.map((service) => <ProviderTile key={service} service={service} config={currentChain[service]} onClick={() => setSelectedService(service)} />)}</CardContent></Card>
        </div>
      </div>

      <Sheet open={Boolean(selectedService)} onOpenChange={(open) => { if (!open) setSelectedService(null); }}><SheetContent side="right" className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader className="px-5"><SheetTitle>Configure {selectedService ? serviceInfo[selectedService].title.toLowerCase() : 'provider'}</SheetTitle><SheetDescription>Changes stay in this panel until you save the provider chain.</SheetDescription></SheetHeader>{selectedService && <div className="flex-1 overflow-y-auto px-5"><ServiceConfigCard kind={selectedService} config={currentChain[selectedService]} providers={providerQuery.data?.providers?.[selectedService] || []} readiness={providerQuery.data?.readiness?.[selectedService] || {}} onProviderChange={(provider) => changeProvider(selectedService, provider)} onParamChange={(field, value) => updateService(selectedService, field, value)} />{saveError && <p role="alert" className="mt-3 rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{saveError}</p>}</div>}<SheetFooter className="border-t px-5"><Button disabled={!chainDirty || blockedBySession || saveMutation.isPending} onClick={saveChain}>{saveMutation.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}{saveMutation.isPending ? 'Saving…' : 'Save provider chain'}</Button></SheetFooter></SheetContent></Sheet>

      <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
        {testOpen && <div className="absolute bottom-full right-0 mb-3"><VoiceTestPanel session={session} agentName={config.name} onClose={closeTestPanel} /></div>}
        <CallAgentDialog agentId={id} agentName={config.name} disabled={isDirty || saveMutation.isPending || testOpen} />
        <Button disabled={isDirty || saveMutation.isPending} onClick={() => testOpen ? closeTestPanel() : setTestOpen(true)} aria-expanded={testOpen} className="h-11 rounded-full px-5 shadow-lg shadow-primary/20"><AudioLines />Test agent</Button>
      </div>
    </AppLayout>
  );
}
