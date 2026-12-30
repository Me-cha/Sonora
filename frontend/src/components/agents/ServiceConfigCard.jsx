import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Cpu, Headphones, Mic2, Volume2 } from 'lucide-react';
import { agentApi } from '@/api/client';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const serviceInfo = {
  stt: { title: 'Speech recognition', description: 'Turn the caller’s speech into text.', Icon: Headphones },
  llm: { title: 'Language model', description: 'Reason over the prompt and conversation.', Icon: Cpu },
  tts: { title: 'Voice synthesis', description: 'Speak the agent’s answer aloud.', Icon: Volume2 },
  sts: { title: 'Realtime speech', description: 'A single model handles input and response audio.', Icon: Mic2 },
};

const languages = [['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['hi', 'Hindi']];
const voices = [['alloy', 'Alloy'], ['coral', 'Coral'], ['shimmer', 'Shimmer'], ['sage', 'Sage'], ['verse', 'Verse']];
const fields = {
  stt: {
    Deepgram: { model: [['nova-3', 'Nova 3'], ['nova-2', 'Nova 2']], language: languages },
    Whisper: { model: [['base', 'Base'], ['small', 'Small'], ['medium', 'Medium']], language: languages },
    OpenAI: { model: [['gpt-4o-mini-transcribe', 'GPT-4o mini transcribe'], ['gpt-4o-transcribe', 'GPT-4o transcribe'], ['whisper-1', 'Whisper 1']], language: languages },
  },
  llm: {
    OpenAI: { model: [['gpt-4.1-mini', 'GPT-4.1 mini'], ['gpt-4.1', 'GPT-4.1'], ['gpt-4o-mini', 'GPT-4o mini']] },
    Anthropic: { model: [['claude-sonnet-4-5', 'Claude Sonnet 4.5'], ['claude-haiku-4-5', 'Claude Haiku 4.5']] },
    Google: { model: [['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite'], ['gemini-3.6-flash', 'Gemini 3.6 Flash']] },
  },
  tts: {
    OpenAI: { model: [['gpt-4o-mini-tts', 'GPT-4o mini TTS']], voice: voices },
    Cartesia: { model: [['sonic-3', 'Sonic 3']], voice_id: [], language: languages },
    'ElevenLabs Dialogue': {
      model: [['eleven_v4_turbo', 'Eleven v4 Turbo'], ['eleven_v4', 'Eleven v4'], ['eleven_v3_conversational', 'Eleven v3 Conversational'], ['eleven_v3', 'Eleven v3']],
      voice_id: [],
      language: languages,
    },
    ElevenLabs: { model: [['eleven_flash_v2_5', 'Eleven Flash v2.5'], ['eleven_multilingual_v2', 'Eleven Multilingual v2']], voice_id: [], language: languages },
  },
  sts: { OpenAIRealtime: { model: [['gpt-realtime', 'GPT Realtime'], ['gpt-realtime-mini', 'GPT Realtime mini']], voice: voices } },
};

function ParameterSelect({ field, options, value, onChange }) {
  const [custom, setCustom] = useState(false);
  const selected = custom || (value && !options.some(([id]) => id === value)) ? '__custom__' : value || '__default__';
  function choose(next) {
    setCustom(next === '__custom__');
    onChange(next === '__default__' || next === '__custom__' ? null : next);
  }
  return (
    <div className="space-y-1.5">
      <Label>{field === 'voice_id' ? 'Voice' : field[0].toUpperCase() + field.slice(1)}</Label>
      <Select value={selected} onValueChange={choose}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="__default__">Provider default</SelectItem>{options.map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}<SelectItem value="__custom__">Custom {field === 'voice_id' ? 'voice ID' : field}…</SelectItem></SelectContent></Select>
      {selected === '__custom__' && <Input aria-label={`Custom ${field}`} value={value || ''} placeholder={field === 'voice_id' ? 'Paste voice ID' : `Enter ${field}`} onChange={(event) => onChange(event.target.value || null)} />}
    </div>
  );
}

export function ServiceConfigCard({ kind, config, providers = [], readiness = {}, onProviderChange, onParamChange }) {
  const usesElevenLabs = kind === 'tts' && ['ElevenLabs', 'ElevenLabs Dialogue'].includes(config?.provider);
  const voiceQuery = useQuery({ queryKey: ['elevenlabs-voices'], queryFn: async ({ signal }) => (await agentApi.elevenLabsVoices({ signal })).data?.voices || [], enabled: usesElevenLabs, staleTime: 300_000, retry: false });
  if (!config) return null;
  const { title, description, Icon } = serviceInfo[kind];
  const providerReady = readiness[config.provider]?.configured;
  const availableFields = fields[kind]?.[config.provider] || {};
  const availableProviders = [...new Set([config.provider, ...providers])];
  return (
    <Card className="shadow-none">
      <CardHeader className="pb-3"><div className="flex items-start gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted"><Icon className="size-4 text-muted-foreground" /></span><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{description}</p></div></div></CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5"><Label>Provider</Label><Select value={config.provider} onValueChange={onProviderChange}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{availableProviders.map((provider) => <SelectItem value={provider} key={provider}>{provider}</SelectItem>)}</SelectContent></Select></div>
        {Object.entries(availableFields).map(([field, options]) => <ParameterSelect key={`${kind}-${config.provider}-${field}`} field={field} options={field === 'voice_id' && usesElevenLabs ? (voiceQuery.data || []).map((voice) => [voice.id, `${voice.name}${voice.requires_paid_plan ? ' · paid plan' : ''}`]) : options} value={config.params?.[field]} onChange={(value) => onParamChange(field, value)} />)}
        {kind === 'llm' && ['OpenAI', 'Anthropic', 'Google'].includes(config.provider) && <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1.5"><Label htmlFor={`${kind}-temperature`}>Temperature</Label><Input id={`${kind}-temperature`} type="number" min="0" max="2" step="0.1" value={config.params?.temperature ?? ''} placeholder="Provider default" onChange={(event) => onParamChange('temperature', event.target.value ? Number(event.target.value) : null)} /></div><div className="space-y-1.5"><Label htmlFor={`${kind}-max-tokens`}>Max tokens</Label><Input id={`${kind}-max-tokens`} type="number" min="1" step="1" value={config.params?.max_tokens ?? ''} placeholder="Provider default" onChange={(event) => onParamChange('max_tokens', event.target.value ? Number(event.target.value) : null)} /></div></div>}
        {usesElevenLabs && voiceQuery.isError && <p className="text-xs text-muted-foreground">{voiceQuery.error.message} You can paste a voice ID manually.</p>}
        {usesElevenLabs && voiceQuery.data?.some((voice) => voice.id === config.params?.voice_id && voice.requires_paid_plan) && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">This copied library voice needs a paid ElevenLabs plan for API synthesis. Choose a premade voice to use a free plan.</p>}
        {config.provider === 'ElevenLabs' && /^eleven_v[34]/.test(config.params?.model ?? '') && (
          <p role="alert" className="text-xs text-destructive">Select ElevenLabs Dialogue to use Eleven v3 or v4.</p>
        )}
        {providerReady === false && <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">Add {readiness[config.provider]?.credential_env || 'provider credentials'} to <code>backend/.env</code>.</p>}
      </CardContent>
    </Card>
  );
}
