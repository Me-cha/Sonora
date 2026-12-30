"""Regression checks for persisted prompts and pipeline-specific validation."""
import unittest
from pydantic import ValidationError
from app.api.v1.agents import AgentConfigRequest


def config():
    return {
        "agent_id": "test-agent", "system_prompt": "Be concise and helpful.",
        "stt": {"provider": "Deepgram", "params": {}},
        "llm": {"provider": "OpenAI", "params": {}},
        "tts": {"provider": "OpenAI", "params": {}},
    }


class ConfigTests(unittest.TestCase):
    def test_prompt_is_preserved(self):
        self.assertEqual(AgentConfigRequest(**config()).model_dump().get("system_prompt"),
                         "Be concise and helpful.")

    def test_realtime_does_not_require_cascaded_services(self):
        payload = {"agent_id": "realtime", "pipeline_type": "speech-to-speech",
                   "sts": {"provider": "OpenAIRealtime", "params": {}}}
        try:
            parsed = AgentConfigRequest(**payload)
        except ValidationError as exc:
            self.fail(f"Speech-to-speech config rejected: {exc.error_count()} errors")
        self.assertEqual(parsed.pipeline_type, "speech-to-speech")

    def test_unknown_pipeline_type_rejected(self):
        with self.assertRaises(ValidationError):
            AgentConfigRequest(**(config() | {"pipeline_type": "typo"}))

    def test_credentials_cannot_be_stored_in_agent_config(self):
        payload = config()
        payload["llm"]["params"]["api_key"] = "test-secret"
        with self.assertRaises(ValidationError):
            AgentConfigRequest(**payload)
