import { useCallback, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { agentApi } from '@/api/client';
import { queryKeys } from '@/hooks/query-keys';
import { addBotOutput, addUserMessage } from '@/lib/conversation';

export function useVoiceSession(agentId) {
  const queryClient = useQueryClient();
  const clientRef = useRef(null);
  const intentionalRef = useRef(false);
  const connectedRef = useRef(false);
  const lastUserInputRef = useRef(null);
  const [state, setState] = useState('disconnected');
  const [activity, setActivity] = useState('idle');
  const [transcript, setTranscript] = useState([]);
  const [error, setError] = useState('');
  const [micEnabled, setMicEnabled] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);
  const lastAudioUpdateRef = useRef(0);
  const startMutation = useMutation({ mutationFn: () => agentApi.start(agentId) });
  const stopMutation = useMutation({ mutationFn: () => agentApi.stop(agentId) });

  const setCachedStatus = useCallback((status) => {
    queryClient.setQueryData(queryKeys.agent(agentId), (old) => old ? { ...old, status } : old);
    queryClient.setQueryData(queryKeys.agents, (old) => old?.[agentId] ? { ...old, [agentId]: { ...old[agentId], status } } : old);
  }, [agentId, queryClient]);

  const refreshRuntime = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.agent(agentId) });
    queryClient.invalidateQueries({ queryKey: queryKeys.agents });
    queryClient.invalidateQueries({ queryKey: ['conversations'] });
  }, [agentId, queryClient]);

  const append = useCallback((role, text) => {
    if (role !== 'user') return;
    setTranscript((items) => addUserMessage(items, text, crypto.randomUUID()));
  }, []);

  const setMuted = useCallback((muted) => {
    clientRef.current?.enableMic(!muted);
    setMicEnabled(!muted);
    if (muted) setAudioLevel(0);
  }, []);

  const sendText = useCallback(async (text) => {
    const value = text.trim();
    if (!value || !clientRef.current || !connectedRef.current) return;
    setError('');
    await clientRef.current.sendText(value);
    // The user-input echo can arrive before or after sendText resolves.
    const now = Date.now();
    if (lastUserInputRef.current?.text !== value || now - lastUserInputRef.current.at > 2000) {
      lastUserInputRef.current = { text: value, at: now };
      append('user', value);
    }
    setActivity('thinking');
  }, [append]);

  const disconnect = useCallback(async () => {
    intentionalRef.current = true;
    if (clientRef.current) {
      await clientRef.current.disconnect();
      clientRef.current = null;
    }
    connectedRef.current = false;
    setState('disconnected');
    setActivity('idle');
    setAudioLevel(0);
  }, []);

  const start = useCallback(async () => {
    lastUserInputRef.current = null;
    setError(''); setTranscript([]); setState('starting'); setActivity('connecting'); setMicEnabled(true); setAudioLevel(0);
    try {
      const [{ PipecatClient }, { WebSocketTransport }] = await Promise.all([
        import('@pipecat-ai/client-js'), import('@pipecat-ai/websocket-transport'),
      ]);
      const response = await startMutation.mutateAsync();
      if (response.data) queryClient.setQueryData(queryKeys.agent(agentId), response.data);
      let connected = false;

      for (let attempt = 0; attempt < 20 && !connected; attempt += 1) {
        const client = new PipecatClient({
          transport: new WebSocketTransport(), enableMic: true, enableCam: false,
          callbacks: {
            onConnected: () => { connectedRef.current = true; setState('connected'); setActivity('listening'); setCachedStatus('running'); },
            onDisconnected: () => {
              setState('disconnected'); setActivity('idle');
              if (connectedRef.current && !intentionalRef.current) refreshRuntime();
              connectedRef.current = false;
            },
            onBotReady: () => { setState('connected'); setActivity('listening'); setCachedStatus('running'); },
            onUserInput: (data) => {
              if (!data?.final || !data.text?.trim()) return;
              const text = data.text.trim();
              const now = Date.now();
              if (lastUserInputRef.current?.text === text && now - lastUserInputRef.current.at < 2000) return;
              lastUserInputRef.current = { text, at: now };
              append('user', data.text);
              setActivity('thinking');
            },
            onBotOutput: (data) => {
              setTranscript((items) => addBotOutput(items, data, crypto.randomUUID()));
              if (data?.will_be_spoken !== false) setActivity('speaking');
            },
            onClientUserAudioLevel: (level) => {
              const now = Date.now();
              if (now - lastAudioUpdateRef.current > 100) {
                lastAudioUpdateRef.current = now;
                setAudioLevel(level);
              }
            },
            onClientBotAudioLevel: (level) => {
              const now = Date.now();
              if (now - lastAudioUpdateRef.current > 100) {
                lastAudioUpdateRef.current = now;
                setAudioLevel(level);
              }
            },
            onBotTtsStarted: () => { setError(''); setActivity('speaking'); },
            onBotTtsStopped: () => setActivity('listening'),
            onError: (event) => {
              const message = event?.data?.message || event?.data?.error || 'Voice session error.';
              setError(message.includes('TTS context') && message.includes('no audio')
                ? 'The voice provider returned no audio. Check the selected voice, account access, and credits. A premade voice may work if you use the ElevenLabs free plan.'
                : message);
              setActivity('error');
            },
            onTransportStateChanged: (transportState) => {
              const normalized = String(transportState).toLowerCase();
              if (normalized === 'connecting') setState('connecting');
            },
          },
        });
        clientRef.current = client;
        try {
          setState(attempt === 0 ? 'starting' : 'connecting');
          await client.connect({ ws_url: import.meta.env.VITE_VOICE_WS_URL || 'ws://127.0.0.1:8765' });
          connected = true;
          connectedRef.current = true;
          intentionalRef.current = false;
          setState('connected'); setActivity('listening'); setCachedStatus('running');
        } catch (connectError) {
          await client.disconnect().catch(() => {});
          clientRef.current = null;
          if (attempt === 19) throw connectError;
          await new Promise((resolve) => window.setTimeout(resolve, 300));
        }
      }
      if (!connected) throw new Error('Could not connect to the local voice listener.');
    } catch (cause) {
      intentionalRef.current = true;
      connectedRef.current = false;
      setState('error'); setActivity('idle'); setError(cause?.message || 'Could not start the voice session.');
      if (clientRef.current) clientRef.current.disconnect().catch(() => {});
      clientRef.current = null;
      try { await stopMutation.mutateAsync(); } catch { /* Keep the start error visible. */ }
      intentionalRef.current = false;
      refreshRuntime();
    }
  }, [agentId, append, queryClient, refreshRuntime, setCachedStatus, startMutation, stopMutation]);

  const stop = useCallback(async () => {
    setError(''); setState('disconnecting'); setActivity('idle');
    try {
      await disconnect();
      await stopMutation.mutateAsync();
      intentionalRef.current = false;
      refreshRuntime();
    } catch (cause) {
      intentionalRef.current = false;
      setError(cause?.message || 'Could not stop the voice session.');
      refreshRuntime();
    }
  }, [disconnect, refreshRuntime, stopMutation]);

  return { state, activity, transcript, error, micEnabled, audioLevel, start, stop, setMuted, sendText, isStarting: startMutation.isPending, isStopping: stopMutation.isPending };
}
