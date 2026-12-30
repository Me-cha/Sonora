"""Capture conversation turns and service measurements for either transport."""
from datetime import datetime, timezone
from statistics import mean
from time import monotonic

from loguru import logger
from pipecat.frames.frames import BotStartedSpeakingFrame, MetricsFrame
from pipecat.metrics.metrics import TTFATMetricsData, TTFBMetricsData
from pipecat.observers.base_observer import BaseObserver
from pipecat.observers.user_bot_latency_observer import UserBotLatencyObserver
from pipecat.processors.frameworks.rtvi.frames import RTVISendTextFrame
from pymongo.errors import PyMongoError

from database.connection import get_database


def now():
    return datetime.now(timezone.utc)


def average_ms(samples):
    return round(mean(samples) * 1000) if samples else None


class SessionTelemetry(BaseObserver):
    def __init__(self, config, channel, bundle=None, call_sid=None):
        super().__init__(observe_every_push=False)
        self.started_at = now()
        self.config = config
        self.channel = channel
        self.call_sid = call_sid
        self.llm_name = None
        self.effective_services = {}
        self.messages = []
        self.metrics = []
        self.response_times = []
        self.llm_ttfb = []
        self.first_answer_token_times = []
        self.first_audio = None
        self._connected_at = None
        self.error_count = 0
        self.latency = UserBotLatencyObserver()
        if bundle is not None:
            self.attach(bundle)

        @self.latency.event_handler("on_latency_measured")
        async def on_latency(_observer, seconds):
            self.response_times.append(seconds)

        @self.latency.event_handler("on_first_bot_speech_latency")
        async def on_first_audio(_observer, seconds):
            self.first_audio = seconds

    def attach(self, bundle):
        self.llm_name = bundle.llm_name
        self.effective_services = bundle.effective_services

        @bundle.transport.event_handler("on_client_connected")
        async def on_connected(_transport, _client):
            self._connected_at = monotonic()

        @bundle.aggregators.user().event_handler("on_user_turn_message_added")
        async def on_user(_aggregator, message):
            self.add_message("user", message.content, message.timestamp)

        @bundle.aggregators.assistant().event_handler("on_assistant_turn_stopped")
        async def on_assistant(_aggregator, message):
            self.add_message("agent", message.content, message.timestamp,
                             interrupted=message.interrupted)

    def add_message(self, role, text, timestamp=None, **details):
        if text and text.strip():
            self.messages.append({"role": role, "text": text.strip(),
                                  "at": timestamp or now().isoformat(), **details})

    async def on_push_frame(self, data):
        frame = data.frame
        if isinstance(frame, BotStartedSpeakingFrame) and self.first_audio is None:
            if self._connected_at is not None:
                self.first_audio = monotonic() - self._connected_at
        elif isinstance(frame, RTVISendTextFrame):
            self.add_message("user", frame.text, source="chat")
        elif isinstance(frame, MetricsFrame):
            for sample in frame.data:
                if isinstance(sample, TTFBMetricsData) and sample.value == 0 and sample.model is None:
                    continue  # PipelineWorker emits startup placeholders.
                self.metrics.append({"kind": type(sample).__name__, "at": now(),
                                     **sample.model_dump(mode="json")})
                if isinstance(sample, TTFBMetricsData) and sample.processor == self.llm_name:
                    self.llm_ttfb.append(sample.value)
                if isinstance(sample, TTFATMetricsData) and sample.processor == self.llm_name:
                    self.first_answer_token_times.append(sample.ttfat)

    def watch_errors(self, worker):
        @worker.event_handler("on_pipeline_error")
        async def on_error(_worker, _frame):
            self.error_count += 1

    async def save(self, status, error=None):
        ended_at = now()
        try:
            await get_database().conversations.insert_one({
                "agent_id": self.config["agent_id"],
                "agent_name": self.config["name"],
                "channel": self.channel,
                "call_sid": self.call_sid,
                "status": status,
                "error": error,
                "config": self.config,
                "effective_services": self.effective_services,
                "started_at": self.started_at,
                "ended_at": ended_at,
                "transcript": sorted(self.messages, key=lambda message: message["at"]),
                "metrics": self.metrics,
                "summary": {
                    "duration_ms": round((ended_at - self.started_at).total_seconds() * 1000),
                    "message_count": len(self.messages),
                    "error_count": self.error_count,
                    "first_response_audio_ms": average_ms([self.first_audio]) if self.first_audio is not None else None,
                    "avg_response_ms": average_ms(self.response_times),
                    "response_samples": len(self.response_times),
                    "avg_first_answer_token_ms": average_ms(self.first_answer_token_times),
                    "avg_llm_ttfb_ms": average_ms(self.llm_ttfb),
                    "llm_samples": len(self.llm_ttfb),
                },
                "first_answer_token_times_ms": [round(value * 1000) for value in self.first_answer_token_times],
                "response_times_ms": [round(value * 1000) for value in self.response_times],
            })
        except PyMongoError:
            logger.exception("Could not save conversation for agent {}", self.config["agent_id"])
