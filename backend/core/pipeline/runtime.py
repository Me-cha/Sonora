"""Managed Pipecat worker/runner lifecycle for one local conversation."""
import asyncio
from pipecat.pipeline.worker import PipelineWorker, PipelineParams
from pipecat.workers.runner import WorkerRunner
from core.pipeline.factory import build_pipeline
from core.pipeline.telemetry import SessionTelemetry

class AgentRuntime:
    def __init__(self, config):
        bundle = build_pipeline(config)
        self.transport = bundle.transport
        self.telemetry = SessionTelemetry(config, "browser", bundle)
        self.worker = PipelineWorker(bundle.pipeline, params=PipelineParams(
            audio_in_sample_rate=16000, audio_out_sample_rate=24000, enable_metrics=True,
            enable_usage_metrics=True), idle_timeout_secs=300,
            observers=[self.telemetry, self.telemetry.latency])
        self.telemetry.watch_errors(self.worker)
        self.runner = WorkerRunner(handle_sigint=False, handle_sigterm=False)
        self._stopping = False
        self._error = None
        self._ready = asyncio.Event()

        @self.worker.event_handler("on_pipeline_error")
        async def on_error(worker, frame):
            if frame.fatal or "consecutive TTS contexts completed with no audio" in str(frame.error):
                self._error = str(frame.error)
                await self.runner.cancel(reason="Pipeline processor could not continue")

        @self.runner.event_handler("on_ready")
        async def runner_ready(runner):
            # A stop request can arrive before runner.run() initializes its shutdown event.
            if self._stopping:
                await self.runner.cancel(reason="Stopped during startup")

        @self.runner.event_handler("on_error")
        async def on_runner_error(*args):
            self._error = "Worker startup error"
            await self.runner.cancel(reason="Worker startup error")

        @self.transport.event_handler("on_client_disconnected")
        async def on_disconnect(transport, client):
            await self.stop()

    async def run(self, on_ready):
        @self.transport.event_handler("on_websocket_ready")
        async def websocket_ready(transport):
            self._ready.set()
            on_ready()

        await self.runner.add_workers(self.worker)
        if self._stopping:
            return
        runner_task = asyncio.create_task(self.runner.run())
        ready_task = asyncio.create_task(self._ready.wait())
        try:
            done, _ = await asyncio.wait([runner_task, ready_task], timeout=25,
                                         return_when=asyncio.FIRST_COMPLETED)
            if not done:
                raise TimeoutError("Voice listener did not start")
            await runner_task
            if self._error:
                raise RuntimeError(self._error)
        finally:
            ready_task.cancel()
            await asyncio.gather(ready_task, return_exceptions=True)
            if not runner_task.done():
                await self.runner.cancel(reason="Runtime cleanup")
                try:
                    await asyncio.wait_for(asyncio.shield(runner_task), timeout=10)
                except TimeoutError:
                    runner_task.cancel()
                    await asyncio.gather(runner_task, return_exceptions=True)

    async def stop(self):
        self._stopping = True
        await self.runner.cancel(reason="Agent stopped")
