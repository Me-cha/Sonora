"""Stored agent contract. Credentials belong only in the server environment."""
from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator

PROVIDERS = {
    "stt": {"Deepgram", "Whisper", "OpenAI"},
    "llm": {"OpenAI", "Anthropic", "Google"},
    "tts": {"Cartesia", "ElevenLabs", "ElevenLabs Dialogue", "OpenAI"},
    "sts": {"OpenAIRealtime"},
}
PARAMS = {
    ("stt", "Deepgram"): {"model", "language"},
    ("stt", "Whisper"): {"model", "language"},
    ("stt", "OpenAI"): {"model", "language"},
    ("llm", "OpenAI"): {"model", "temperature", "max_tokens"},
    ("llm", "Anthropic"): {"model", "temperature", "max_tokens"},
    ("llm", "Google"): {"model", "temperature", "max_tokens"},
    ("tts", "Cartesia"): {"model", "voice_id", "language"},
    ("tts", "ElevenLabs"): {"model", "voice_id", "language"},
    ("tts", "ElevenLabs Dialogue"): {"model", "voice_id", "language"},
    ("tts", "OpenAI"): {"model", "voice"},
    ("sts", "OpenAIRealtime"): {"model", "voice"},
}

class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")

class ServiceConfig(StrictModel):
    provider: str
    params: dict[str, str | int | float] = Field(default_factory=dict)

    @model_validator(mode="after")
    def no_credentials(self):
        if any(k.lower() in {"api_key", "token", "secret", "password"} for k in self.params):
            raise ValueError("Configure credentials in the server environment, not agent settings")
        return self

class TransportConfig(StrictModel):
    type: Literal["websocket"] = "websocket"
    host: Literal["0.0.0.0"] = "0.0.0.0"
    port: Literal[8765] = 8765

class AgentConfigRequest(StrictModel):
    agent_id: str = Field(default="pending", min_length=1, max_length=80, pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]*$")
    name: str = Field(default="", max_length=200)
    description: str = Field(default="", max_length=1000)
    system_prompt: str = Field(default="You are a helpful voice assistant.", max_length=50000)
    pipeline_type: Literal["cascaded", "speech-to-speech"] = "cascaded"
    stt: ServiceConfig | None = None
    llm: ServiceConfig | None = None
    tts: ServiceConfig | None = None
    sts: ServiceConfig | None = None
    transport: TransportConfig = Field(default_factory=TransportConfig)

    @model_validator(mode="after")
    def validate_services(self):
        required = ("sts",) if self.pipeline_type == "speech-to-speech" else ("stt", "llm", "tts")
        for category in PROVIDERS:
            service = getattr(self, category)
            if category in required and service is None:
                raise ValueError(f"{category} is required for {self.pipeline_type}")
            if category not in required and service is not None:
                raise ValueError(f"{category} is not used by {self.pipeline_type}")
            if service is None:
                continue
            if service.provider not in PROVIDERS[category]:
                raise ValueError(f"Unsupported {category} provider")
            if set(service.params) - PARAMS[category, service.provider]:
                raise ValueError(f"Unsupported parameters for {category}/{service.provider}")
            for key, value in service.params.items():
                if key == "temperature":
                    if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= 2:
                        raise ValueError("temperature must be a number between 0 and 2")
                elif key == "max_tokens":
                    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
                        raise ValueError("max_tokens must be a positive integer")
                elif not isinstance(value, str) or not value.strip():
                    raise ValueError(f"{key} must be a non-empty string")
            model = service.params.get("model")
            if service.provider == "ElevenLabs Dialogue" and model and not model.startswith(("eleven_v3", "eleven_v4")):
                raise ValueError("ElevenLabs Dialogue requires an Eleven v3 or v4 model")
        return self

class AgentConfigUpdate(StrictModel):
    """Partial top-level update; a supplied service replaces that whole service."""
    name: str | None = Field(default=None, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    system_prompt: str | None = Field(default=None, max_length=50000)
    pipeline_type: Literal["cascaded", "speech-to-speech"] | None = None
    stt: ServiceConfig | None = None
    llm: ServiceConfig | None = None
    tts: ServiceConfig | None = None
    sts: ServiceConfig | None = None
    transport: TransportConfig | None = None

class AgentResponse(BaseModel):
    success: bool = True
    message: str
    agent_id: str | None = None
    data: dict[str, Any] | None = None
