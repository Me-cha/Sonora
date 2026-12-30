"""Outbound Twilio calls and their one-time Pipecat media streams."""
import asyncio
import base64
import json
import os
import re
import secrets
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from xml.sax.saxutils import escape

from fastapi import HTTPException, WebSocket
from pipecat.pipeline.worker import PipelineParams, PipelineWorker
from pipecat.runner.types import WebSocketRunnerArguments
from pipecat.runner.utils import create_transport
from pipecat.workers.runner import WorkerRunner

from core.agent_manager import agent_manager
from core.pipeline.factory import build_pipeline
from core.pipeline.telemetry import SessionTelemetry
from core.services.catalog import check_credentials

_pending: dict[str, dict] = {}
_active_call = False
_lock = asyncio.Lock()


def call_in_progress() -> bool:
    return _active_call


async def _expire_pending(token: str):
    await asyncio.sleep(180)
    global _active_call
    async with _lock:
        if _pending.pop(token, None):
            _active_call = False


def _settings():
    names = ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER", "PUBLIC_BASE_URL")
    values = {name: os.getenv(name, "").strip() for name in names}
    missing = [name for name, value in values.items() if not value]
    if missing:
        raise HTTPException(503, "Set these server environment variables: " + ", ".join(missing))
    parsed = urlparse(values["PUBLIC_BASE_URL"])
    if parsed.scheme != "https" or not parsed.hostname or parsed.hostname in {"localhost", "127.0.0.1"}:
        raise HTTPException(503, "PUBLIC_BASE_URL must be a public HTTPS URL that forwards to port 8000")
    # Accept common formatting in .env while sending E.164 to Twilio.
    values["TWILIO_FROM_NUMBER"] = re.sub(r"[\s().-]", "", values["TWILIO_FROM_NUMBER"])
    if not re.fullmatch(r"\+[1-9]\d{1,14}", values["TWILIO_FROM_NUMBER"]):
        raise HTTPException(503, "TWILIO_FROM_NUMBER must be in E.164 format")
    return values


async def dial_agent(agent_id: str, to_number: str) -> dict:
    if not re.fullmatch(r"\+[1-9]\d{1,14}", to_number):
        raise HTTPException(422, "Phone number must be in E.164 format")
    settings = _settings()
    global _active_call
    async with agent_manager._lock, _lock:
        if _active_call or _pending or any(not e["task"].done() for e in agent_manager.active_agents.values()):
            raise HTTPException(409, "Finish the current voice session before calling")
        config = await agent_manager.get_agent_config(agent_id)
        try:
            check_credentials(config)
        except ValueError as exc:
            raise HTTPException(503, str(exc)) from exc
        token = secrets.token_urlsafe(32)
        _pending[token] = config
        _active_call = True
        asyncio.create_task(_expire_pending(token))

    base = settings["PUBLIC_BASE_URL"].rstrip("/").replace("https://", "wss://", 1)
    stream_url = escape(f"{base}/api/v1/telephony/stream/{token}", {'"': '&quot;'})
    twiml = f'<Response><Connect><Stream url="{stream_url}" /></Connect></Response>'
    account = settings["TWILIO_ACCOUNT_SID"]
    credentials = base64.b64encode(f'{account}:{settings["TWILIO_AUTH_TOKEN"]}'.encode()).decode()
    request = Request(
        f"https://api.twilio.com/2010-04-01/Accounts/{account}/Calls.json",
        data=urlencode({"To": to_number, "From": settings["TWILIO_FROM_NUMBER"], "Twiml": twiml}).encode(),
        headers={"Authorization": f"Basic {credentials}", "Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        def send():
            with urlopen(request, timeout=15) as response:
                return json.load(response)
        result = await asyncio.to_thread(send)
        return {"call_sid": result["sid"], "status": result.get("status", "queued"), "to_number": to_number}
    except HTTPError as exc:
        try:
            body = json.loads(exc.read().decode("utf-8"))
            detail = body.get("message", "")
            provider_code = body.get("code")
        except (UnicodeDecodeError, json.JSONDecodeError, AttributeError):
            detail, provider_code = "", None
        provider_reason = f": {detail}" if detail else ""
        provider_code_text = f" (Twilio code {provider_code})" if provider_code else ""
        raise HTTPException(
            502,
            f"Twilio rejected the call (HTTP {exc.code}){provider_code_text}{provider_reason}",
        ) from exc
    except (URLError, TimeoutError) as exc:
        raise HTTPException(502, "Could not reach Twilio to start the call") from exc
    finally:
        # Keep the reservation only after a successful REST response.
        if "result" not in locals():
            async with _lock:
                _pending.pop(token, None)
                _active_call = False


async def handle_stream(websocket: WebSocket, token: str):
    global _active_call
    async with _lock:
        config = _pending.pop(token, None)
    if config is None:
        await websocket.close(code=1008)
        return
    runner = None
    telemetry = SessionTelemetry(config, "twilio")
    outcome = "completed"
    error = None
    try:
        await websocket.accept()
        runner_args = WebSocketRunnerArguments(websocket=websocket)
        transport = await asyncio.wait_for(create_transport(runner_args), timeout=10)
        if runner_args.transport_type != "twilio":
            raise ValueError("Expected Twilio Media Streams")
        telemetry.call_sid = runner_args.call_data.call_id
        bundle = build_pipeline(config, transport=transport)
        telemetry.attach(bundle)
        worker = PipelineWorker(bundle.pipeline, params=PipelineParams(
            audio_in_sample_rate=8000, audio_out_sample_rate=8000, enable_metrics=True,
            enable_usage_metrics=True), idle_timeout_secs=300, enable_rtvi=False,
            observers=[telemetry, telemetry.latency])
        telemetry.watch_errors(worker)
        runner = WorkerRunner(handle_sigint=False, handle_sigterm=False)
        @transport.event_handler("on_client_disconnected")
        async def on_disconnect(_transport, _client):
            await runner.cancel(reason="Phone call ended")
        @worker.event_handler("on_pipeline_error")
        async def on_pipeline_error(_worker, frame):
            nonlocal error
            if frame.fatal or "consecutive TTS contexts completed with no audio" in str(frame.error):
                error = str(frame.error)
                await runner.cancel(reason="Voice pipeline failed")

        await runner.add_workers(worker)
        await runner.run()
        if error:
            outcome = "failed"
    except asyncio.CancelledError:
        outcome = "cancelled"
        raise
    except Exception as exc:
        outcome = "failed"
        error = f"Phone runtime failed ({type(exc).__name__})"
        raise
    finally:
        try:
            if runner:
                await runner.cancel(reason="Twilio stream closed")
            await telemetry.save(outcome, error)
        finally:
            async with _lock:
                _active_call = False
