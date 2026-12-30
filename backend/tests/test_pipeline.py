"""Exercise real Pipecat constructors and lifecycle without contacting AI providers."""
import asyncio
import unittest
from unittest.mock import patch

from app.schemas.config import AgentConfigRequest
from core.pipeline.factory import build_pipeline, create_transport, PipelineBundle
from core.pipeline.context_agg import create_aggregators, create_context
from core.pipeline.runtime import AgentRuntime
from core.services.catalog import create_service
from pipecat.pipeline.pipeline import Pipeline
from pipecat.processors.frame_processor import FrameProcessor
from websockets.asyncio.client import connect

KEYS = {name: "test-only-not-a-real-key" for name in (
    "OPENAI_API_KEY", "DEEPGRAM_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY",
    "CARTESIA_API_KEY", "ELEVENLABS_API_KEY")}

class PassThrough(FrameProcessor):
    async def process_frame(self, frame, direction):
        await super().process_frame(frame, direction)
        await self.push_frame(frame, direction)


def local_bundle(_config):
    transport = create_transport({})
    context = create_context()
    aggregators = create_aggregators(context)
    pipeline = Pipeline([transport.input(), aggregators.user(), PassThrough(),
                         transport.output(), aggregators.assistant()])
    return PipelineBundle(pipeline, transport, context, aggregators,
                          llm_name=None, effective_services={})

class PipelineTests(unittest.IsolatedAsyncioTestCase):
    async def test_prompt_and_context_are_isolated_per_pipeline(self):
        config = AgentConfigRequest(agent_id="one", system_prompt="First prompt",
            stt={"provider": "Deepgram"}, llm={"provider": "OpenAI"},
            tts={"provider": "OpenAI"}).model_dump(mode="json")
        with patch.dict("os.environ", KEYS):
            first = build_pipeline(config)
            second = build_pipeline(config | {"agent_id": "two", "system_prompt": "Second prompt"})
        self.assertEqual(first.context.messages, [])
        self.assertEqual(second.context.messages, [])
        self.assertIsNot(first.context, second.context)

    async def test_current_provider_settings_construct_without_network_calls(self):
        cases = [
            ("stt", "Deepgram", {"model": "nova-3", "language": "en"}),
            ("stt", "OpenAI", {"model": "whisper-1"}),
            ("llm", "OpenAI", {"model": "gpt-4.1-mini", "temperature": 0.5}),
            ("llm", "Anthropic", {}), ("llm", "Google", {}),
            ("tts", "Cartesia", {"language": "en"}),
            ("tts", "ElevenLabs", {"language": "en"}),
            ("tts", "ElevenLabs Dialogue", {"model": "eleven_v3_conversational", "language": "en"}),
            ("tts", "ElevenLabs Dialogue", {"model": "eleven_v4_turbo"}),
            ("tts", "OpenAI", {"voice": "alloy"}),
            ("sts", "OpenAIRealtime", {"voice": "alloy"}),
        ]
        with patch.dict("os.environ", KEYS):
            for category, provider, params in cases:
                with self.subTest(category=category, provider=provider):
                    service = create_service(category, {"provider": provider, "params": params})
                    self.assertIsInstance(service, FrameProcessor)

    async def test_socket_start_disconnect_cleanup_and_restart(self):
        # Replace only external AI processors; exercise the actual transport, worker and runner.
        for _ in range(2):
            with patch("core.pipeline.runtime.build_pipeline", side_effect=local_bundle):
                runtime = AgentRuntime({})
            ready = asyncio.Event()
            task = asyncio.create_task(runtime.run(ready.set))
            try:
                await asyncio.wait_for(ready.wait(), timeout=15)
                async with connect("ws://127.0.0.1:8765", origin="http://localhost:5173"):
                    self.assertFalse(task.done())
                await asyncio.wait_for(task, timeout=15)
            finally:
                await runtime.stop()
                await asyncio.wait_for(task, timeout=15)

    async def test_stop_during_startup_finishes_without_open_listener(self):
        with patch("core.pipeline.runtime.build_pipeline", side_effect=local_bundle):
            runtime = AgentRuntime({})
        task = asyncio.create_task(runtime.run(lambda: None))
        await asyncio.sleep(0)
        await runtime.stop()
        await asyncio.wait_for(task, timeout=15)
        # Binding proves the runtime released its listening socket.
        server = await asyncio.start_server(lambda r, w: w.close(), "0.0.0.0", 8765)
        server.close()
        await server.wait_closed()
