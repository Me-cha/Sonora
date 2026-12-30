"""Lazy provider construction using Pipecat 1.19 settings, with server-owned keys."""
import importlib
import os
from app.schemas.config import PROVIDERS

SPECS = {
    ("stt", "Deepgram"): ("deepgram.stt", "DeepgramSTTService", "DEEPGRAM_API_KEY"),
    ("stt", "Whisper"): ("whisper.stt", "WhisperSTTService", None),
    ("stt", "OpenAI"): ("openai.stt", "OpenAISTTService", "OPENAI_API_KEY"),
    ("llm", "OpenAI"): ("openai.llm", "OpenAILLMService", "OPENAI_API_KEY"),
    ("llm", "Anthropic"): ("anthropic.llm", "AnthropicLLMService", "ANTHROPIC_API_KEY"),
    ("llm", "Google"): ("google.llm", "GoogleLLMService", "GOOGLE_API_KEY"),
    ("tts", "Cartesia"): ("cartesia.tts", "CartesiaTTSService", "CARTESIA_API_KEY"),
    ("tts", "ElevenLabs"): ("elevenlabs.tts", "ElevenLabsTTSService", "ELEVENLABS_API_KEY"),
    ("tts", "ElevenLabs Dialogue"): ("elevenlabs.dialogue.tts", "ElevenLabsDialogueTTSService", "ELEVENLABS_API_KEY"),
    ("tts", "OpenAI"): ("openai.tts", "OpenAIRealtimeTTSService", "OPENAI_API_KEY"),
    ("sts", "OpenAIRealtime"): ("openai.realtime.llm", "OpenAIRealtimeLLMService", "OPENAI_API_KEY"),
}

def provider_readiness():
    return {category: {provider: {
        "configured": not SPECS[category, provider][2] or bool(os.getenv(SPECS[category, provider][2], "").strip()),
        "credential_env": SPECS[category, provider][2],
        "note": "Downloads a model on first start" if provider == "Whisper" else "Live provider connection not verified",
    } for provider in sorted(providers)} for category, providers in PROVIDERS.items()}

def check_credentials(config: dict):
    categories = ("sts",) if config["pipeline_type"] == "speech-to-speech" else ("stt", "llm", "tts")
    missing = {SPECS[c, config[c]["provider"]][2] for c in categories
               if SPECS[c, config[c]["provider"]][2] and
               not os.getenv(SPECS[c, config[c]["provider"]][2], "").strip()}
    if missing:
        raise ValueError("Set server environment variables before starting voice: " + ", ".join(sorted(missing)))

def create_service(category: str, config: dict, system_prompt: str | None = None):
    module, class_name, env = SPECS[category, config["provider"]]
    service_class = getattr(importlib.import_module("pipecat.services." + module), class_name)
    params = dict(config.get("params", {}))
    if category in {"llm", "sts"} and system_prompt:
        params["system_instruction"] = system_prompt
    kwargs = {"api_key": os.environ[env]} if env else {}
    if "language" in params:
        from pipecat.transcriptions.language import Language
        params["language"] = Language(params["language"])
    if "voice_id" in params:
        params["voice"] = params.pop("voice_id")
    if category == "tts" and config["provider"] == "Cartesia":
        params.setdefault("voice", "79a125e8-cd45-4c13-8a67-188112f4dd22")
    if category == "tts" and config["provider"] in {"ElevenLabs", "ElevenLabs Dialogue"}:
        if config["provider"] == "ElevenLabs" and params.get("model", "").startswith(("eleven_v3", "eleven_v4")):
            raise ValueError("Select ElevenLabs Dialogue as the voice synthesis provider for Eleven v3 and v4 models")
        params.setdefault("voice", "EXAVITQu4vr4xnSDxMaL")
    if category == "sts":
        from pipecat.services.openai.realtime.events import SessionProperties, AudioConfiguration, AudioOutput
        voice = params.pop("voice", "alloy")
        params["session_properties"] = SessionProperties(audio=AudioConfiguration(output=AudioOutput(voice=voice)))
    return service_class(settings=service_class.Settings(**params), **kwargs)

def registry(category):
    """Compatibility facade for existing registry imports."""
    def adapter(provider):
        class Adapter:
            def __init__(self, **params):
                self.service = create_service(category, {"provider": provider, "params": params})
            def get_service(self):
                return self.service
        return Adapter
    return {provider: adapter(provider) for provider in sorted(PROVIDERS[category])}
