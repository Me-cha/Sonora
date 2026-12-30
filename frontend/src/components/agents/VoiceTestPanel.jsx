import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  LoaderCircle,
  MessageSquareText,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Send,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";

const phaseLabel = {
  idle: "Ready to connect",
  connecting: "Connecting",
  listening: "Listening",
  thinking: "Thinking",
  speaking: "Speaking",
  error: "Voice error",
};
const waveShape = [
  0.25, 0.45, 0.7, 0.4, 0.85, 0.55, 1, 0.65, 0.35, 0.8, 0.5, 0.95, 0.4, 0.7,
  0.3, 0.55, 0.25,
];

export function VoiceTestPanel({ session, agentName, onClose }) {
  const [showTranscript, setShowTranscript] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const transcriptEndRef = useRef(null);
  const connected = session.state === "connected";
  const pending =
    session.isStarting ||
    ["starting", "connecting", "disconnecting"].includes(session.state);
  const phase = session.error
    ? "Voice error"
    : phaseLabel[session.activity] ||
      (pending ? "Connecting" : "Ready to connect");

  useEffect(() => {
    if (showTranscript)
      transcriptEndRef.current?.scrollIntoView({
        block: "end",
        behavior: "smooth",
      });
  }, [showTranscript, session.transcript]);

  async function submitMessage(event) {
    event.preventDefault();
    const text = message.trim();
    if (!text || !connected || sending) return;
    setSending(true);
    setSendError("");
    try {
      await session.sendText(text);
      setMessage("");
      setShowTranscript(true);
    } catch (error) {
      setSendError(error?.message || "Could not send this message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section
      role="dialog"
      aria-label={`Test ${agentName || "agent"}`}
      className={`flex max-h-[calc(100dvh-6.5rem)] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl shadow-black/15 transition-[width] duration-250 ease-out motion-reduce:transition-none ${showTranscript ? "w-[min(33rem,calc(100vw-2.5rem))]" : "w-[min(24rem,calc(100vw-2.5rem))]"}`}
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">
            {agentName || "Agent"}{" "}
            <span className="font-normal text-muted-foreground">
              · live test
            </span>
          </h2>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className={`size-1.5 rounded-full ${connected ? "bg-emerald-500" : pending ? "bg-amber-500" : "bg-muted-foreground/40"}`}
            />
            {phase}
            {connected && !session.micEnabled ? " · microphone muted" : ""}
          </p>
        </div>
        <Button
          type="button"
          size="icon-sm"
          variant="ghost"
          aria-label="Close test panel"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </header>

      <div className={`min-h-0 shrink overflow-hidden transition-[height] duration-250 ease-out motion-reduce:transition-none ${showTranscript ? "h-[min(29rem,calc(100dvh-13.5rem))]" : "h-55"}`}>
        {showTranscript ? (
          <div className="flex h-full min-h-0 flex-col bg-muted/15">
            <div className="flex items-center justify-between border-b px-4 py-2 text-[11px] text-muted-foreground">
              <span>Conversation</span>
              <span>{session.transcript.length} messages</span>
            </div>
            <ScrollArea className="min-h-0 flex-1 px-4 py-3">
              {session.transcript.length ? (
                <div className="space-y-3">
                  {session.transcript.map((entry) => (
                    <div
                      key={entry.id}
                      className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[88%] rounded-xl px-3 py-2 text-xs leading-relaxed ${entry.role === "user" ? "bg-primary text-primary-foreground" : "border bg-background text-foreground"}`}
                      >
                        <p
                          className={`mb-1 text-[10px] font-semibold ${entry.role === "user" ? "text-primary-foreground/70" : "text-muted-foreground"}`}
                        >
                          {entry.role === "user" ? "You" : "Agent"}
                        </p>
                        <p className="whitespace-pre-wrap break-words">
                          {entry.text}
                        </p>
                      </div>
                    </div>
                  ))}
                  <div ref={transcriptEndRef} />
                </div>
              ) : (
                <p className="py-16 text-center text-xs text-muted-foreground">
                  Your conversation will appear here.
                </p>
              )}
            </ScrollArea>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-5 bg-gradient-to-b from-primary/5 to-background px-6">
            <div
              aria-hidden="true"
              className="flex h-20 w-full items-center justify-center gap-1 overflow-hidden"
            >
              <span className="h-px min-w-3 flex-1 bg-primary/30" />
              {waveShape.map((shape, index) => (
                <span
                  key={index}
                  className="w-1 rounded-full bg-primary/70 transition-[height] duration-100"
                  style={{
                    height: `${Math.max(5, Math.round((connected ? 13 + session.audioLevel * 45 : 8) * shape))}px`,
                  }}
                />
              ))}
              <span className="h-px min-w-3 flex-1 bg-primary/30" />
            </div>
            <p className="text-center text-xs text-muted-foreground">
              {connected
                ? session.micEnabled
                  ? "Talk naturally, or type a message below."
                  : "Microphone muted. Type a message or unmute."
                : "Connect to talk with your saved agent."}
            </p>
          </div>
        )}

      </div>
      {(session.error || sendError) && (
        <p
          role="alert"
          className="max-h-20 overflow-y-auto border-t border-destructive/20 bg-destructive/5 px-4 py-2 text-xs text-destructive"
        >
          {sendError || session.error}
        </p>
      )}
      <div className="shrink-0 border-t bg-background p-3">
        <form onSubmit={submitMessage} className="flex items-center gap-2">
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            disabled={!connected}
            aria-label={
              session.micEnabled ? "Mute microphone" : "Unmute microphone"
            }
            title={session.micEnabled ? "Mute microphone" : "Unmute microphone"}
            onClick={() => session.setMuted(session.micEnabled)}
          >
            {session.micEnabled ? (
              <Mic className="size-4" />
            ) : (
              <MicOff className="size-4" />
            )}
          </Button>
          <div className="flex min-w-0 flex-1 items-center rounded-lg border focus-within:ring-2 focus-within:ring-ring/30">
            <Input
              aria-label="Message to agent"
              placeholder="Type a message…"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              disabled={!connected || sending}
              className="h-8 border-0 shadow-none focus-visible:ring-0"
            />
            <Button
              type="submit"
              size="icon-sm"
              variant="ghost"
              disabled={!connected || !message.trim() || sending}
              aria-label="Send message"
              className="mr-0.5 shrink-0"
            >
              {sending ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </div>
          <Button
            type="button"
            size="icon-sm"
            variant={showTranscript ? "secondary" : "outline"}
            aria-label={
              showTranscript ? "Show voice visualizer" : "Show transcript"
            }
            aria-pressed={showTranscript}
            title={showTranscript ? "Show voice visualizer" : "Show transcript"}
            onClick={() => setShowTranscript((value) => !value)}
          >
            {showTranscript ? (
              <AudioLines className="size-4" />
            ) : (
              <MessageSquareText className="size-4" />
            )}
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant={connected ? "destructive" : "default"}
            disabled={pending}
            aria-label={connected ? "Disconnect agent" : "Connect agent"}
            title={connected ? "Disconnect agent" : "Connect agent"}
            onClick={connected ? session.stop : session.start}
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : connected ? (
              <PhoneOff className="size-4" />
            ) : (
              <Phone className="size-4" />
            )}
          </Button>
        </form>
      </div>
    </section>
  );
}
