"""Build current Pipecat processors; construction is separate from persistence."""
from dataclasses import dataclass
from app.schemas.config import AgentConfigRequest
from core.services.catalog import check_credentials, create_service
from core.pipeline.context_agg import create_context, create_aggregators
from pipecat.pipeline.pipeline import Pipeline
from pipecat.serializers.protobuf import ProtobufFrameSerializer
from pipecat.transports.websocket.server import SingleClientWebsocketServerTransport, SingleClientWebsocketServerParams
from pipecat.transports.base_transport import BaseTransport

@dataclass
class PipelineBundle:
    pipeline: Pipeline
    transport: BaseTransport
    context: object
    aggregators: object
    llm_name: str | None
    effective_services: dict

def create_transport(transport_config: dict):
    # One local listener, one active conversation; agent config cannot expose arbitrary ports.
    return SingleClientWebsocketServerTransport(
        host="0.0.0.0", port=8765,
        params=SingleClientWebsocketServerParams(
            audio_in_enabled=True, audio_out_enabled=True,
            serializer=ProtobufFrameSerializer(), add_wav_header=False,
            allowed_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:3000", "http://127.0.0.1:3000"],
        ),
    )

def build_pipeline(config: dict, transport: BaseTransport | None = None) -> PipelineBundle:
    config = AgentConfigRequest.model_validate(config).model_dump(mode="json")
    check_credentials(config)
    transport = transport or create_transport(config["transport"])
    context = create_context()
    aggregators = create_aggregators(context)
    categories = ("sts",) if config["pipeline_type"] == "speech-to-speech" else ("stt", "llm", "tts")
    services = {
        kind: create_service(kind, config[kind], config["system_prompt"])
        for kind in categories
    }
    if "sts" in services:
        stages = [transport.input(), aggregators.user(), services["sts"],
                  transport.output(), aggregators.assistant()]
    else:
        stages = [transport.input(), services["stt"], aggregators.user(), services["llm"],
                  services["tts"], transport.output(), aggregators.assistant()]

    effective_services = {}
    for kind, service in services.items():
        settings = {}
        for key in ("model", "voice", "language", "temperature", "max_tokens"):
            value = getattr(service.settings, key, None)
            if isinstance(value, (str, int, float)):
                settings[key] = value
        effective_services[kind] = settings
    llm_name = services["llm"].name if "llm" in services else None
    return PipelineBundle(Pipeline(stages), transport, context, aggregators, llm_name,
                          effective_services)

def create_pipeline(config: dict) -> Pipeline:
    return build_pipeline(config).pipeline

def validate_agent_config(config: dict) -> bool:
    AgentConfigRequest.model_validate(config)
    return True
