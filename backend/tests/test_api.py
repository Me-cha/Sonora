"""Integration tests use a unique disposable database, never the operator database."""
import asyncio
from datetime import datetime
import os
import io
import json
from urllib.parse import parse_qs
from unittest.mock import patch
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from pymongo import AsyncMongoClient
from bson import ObjectId
from app.main import app

@pytest.fixture
def database(monkeypatch):
    db_name = "telephony_test_" + uuid4().hex
    monkeypatch.setenv("MONGO_DB", db_name)
    for name in ("OPENAI_API_KEY", "DEEPGRAM_API_KEY", "CARTESIA_API_KEY", "ELEVENLABS_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY"):
        monkeypatch.delenv(name, raising=False)
    yield db_name
    async def cleanup():
        client = AsyncMongoClient(os.environ["MONGO_URL"])
        try:
            await client.drop_database(db_name)
        finally:
            await client.close()
    asyncio.run(cleanup())

@pytest.fixture
def client(database):
    with TestClient(app, base_url="http://127.0.0.1") as client:
        yield client

def payload(client, agent_id="integration-agent"):
    config = client.get("/api/v1/agents/config/template").json()["data"]["cascaded_template"]
    config.update(agent_id=agent_id, system_prompt="Ask which book I want to discuss.")
    return config

def test_create_edit_and_delete_without_provider_credentials(client):
    config = payload(client)
    created = client.post("/api/v1/agents/", json=config)
    assert created.status_code == 201, created.text
    assert created.json()["data"]["config"]["system_prompt"] == "Ask which book I want to discuss."
    assert created.json()["data"]["status"] == "stored"
    agent_id = created.json()["agent_id"]
    assert ObjectId.is_valid(agent_id)
    assert created.json()["data"]["config"]["agent_id"] == agent_id
    assert client.get("/ready").status_code == 200
    listing = client.get("/api/v1/agents/").json()["data"]["agents"]
    assert agent_id in listing
    edited = client.put(f"/api/v1/agents/{agent_id}", json={"system_prompt": "Speak only Spanish."})
    assert edited.status_code == 200
    fetched = client.get(f"/api/v1/agents/{agent_id}").json()["data"]
    assert fetched["config"]["system_prompt"] == "Speak only Spanish."
    assert fetched["config"]["stt"] == config["stt"]
    assert datetime.fromisoformat(fetched["created_at"]) <= datetime.fromisoformat(fetched["updated_at"])
    assert client.delete(f"/api/v1/agents/{agent_id}").status_code == 200
    assert client.get(f"/api/v1/agents/{agent_id}").status_code == 404

def test_saved_prompt_survives_application_restart(database):
    with TestClient(app, base_url="http://127.0.0.1") as client:
        response = client.post("/api/v1/agents/", json=payload(client))
        assert response.status_code == 201
        agent_id = response.json()["agent_id"]
    with TestClient(app, base_url="http://127.0.0.1") as restarted:
        response = restarted.get(f"/api/v1/agents/{agent_id}")
        assert response.status_code == 200
        assert response.json()["data"]["config"]["system_prompt"] == "Ask which book I want to discuss."
        assert response.json()["data"]["status"] == "stored"

def test_same_template_creates_distinct_mongo_ids(client):
    config = payload(client)
    first = client.post("/api/v1/agents/", json=config)
    config["system_prompt"] = "Wrong replacement"
    second = client.post("/api/v1/agents/", json=config)
    assert first.status_code == second.status_code == 201
    first_id, second_id = first.json()["agent_id"], second.json()["agent_id"]
    assert first_id != second_id
    assert client.get(f"/api/v1/agents/{first_id}").json()["data"]["config"]["system_prompt"] == "Ask which book I want to discuss."
    assert client.get(f"/api/v1/agents/{second_id}").json()["data"]["config"]["system_prompt"] == "Wrong replacement"

def test_templates_validate_and_invalid_update_does_not_change_record(client):
    templates = client.get("/api/v1/agents/config/template").json()["data"]
    for config in [*(item["config"] for item in templates["templates"]), templates["cascaded_template"], templates["speech_to_speech_template"]]:
        assert client.post("/api/v1/agents/", json=config).status_code == 201
    agent_id = client.post("/api/v1/agents/", json=templates["cascaded_template"]).json()["agent_id"]
    before = client.get(f"/api/v1/agents/{agent_id}").json()["data"]["config"]
    assert client.put(f"/api/v1/agents/{agent_id}", json={"pipeline_type": "speech-to-speech"}).status_code == 422
    assert client.put(f"/api/v1/agents/{agent_id}", json={"system_prompt": None}).status_code == 422
    assert client.get(f"/api/v1/agents/{agent_id}").json()["data"]["config"] == before

def test_start_reports_missing_credentials_without_losing_saved_agent(client):
    agent_id = client.post("/api/v1/agents/", json=payload(client)).json()["agent_id"]
    response = client.post(f"/api/v1/agents/{agent_id}/start")
    assert response.status_code == 503
    assert "OPENAI_API_KEY" in response.json()["detail"]
    assert client.get(f"/api/v1/agents/{agent_id}").json()["data"]["status"] == "stored"
    assert client.post(f"/api/v1/agents/{agent_id}/stop").status_code == 200
    assert client.post("/api/v1/agents/missing/start").status_code == 404

def test_customer_crud_awaits_database_and_serializes_ids(client):
    response = client.post("/api/v1/customers/", json={"name": "Test contact", "phone": "+12025550123"})
    assert response.status_code == 200
    customer_id = response.json()
    assert client.get(f"/api/v1/customers/{customer_id}").json()["name"] == "Test contact"
    assert client.put(f"/api/v1/customers/{customer_id}", json={"notes": "Updated"}).status_code == 200
    assert client.get("/api/v1/customers/").json()[0]["notes"] == "Updated"
    assert client.delete(f"/api/v1/customers/{customer_id}").status_code == 200
    assert client.get("/api/v1/customers/invalid-id").status_code == 422

def test_local_origin_and_provider_contract(client):
    response = client.get("/api/v1/agents/providers/available").json()["data"]
    assert response["providers"]["transport"] == ["websocket"]
    assert response["readiness"]["llm"]["OpenAI"]["configured"] is False
    assert client.get("/health", headers={"host": "untrusted.example"}).status_code == 403
    preflight = client.options("/api/v1/agents/", headers={"origin": "https://untrusted.example", "access-control-request-method": "POST"})
    assert "access-control-allow-origin" not in preflight.headers

def test_outbound_call_uses_saved_agent_and_twilio_media_stream(client, monkeypatch):
    agent_id = client.post("/api/v1/agents/", json=payload(client)).json()["agent_id"]
    for key, value in {
        "DEEPGRAM_API_KEY": "test-key", "OPENAI_API_KEY": "test-key",
        "TWILIO_ACCOUNT_SID": "CA" + "1" * 32, "TWILIO_AUTH_TOKEN": "test-token",
        "TWILIO_FROM_NUMBER": "+12025550100", "PUBLIC_BASE_URL": "https://voice.example.com",
    }.items():
        monkeypatch.setenv(key, value)
    captured = {}
    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["body"] = parse_qs(request.data.decode())
        return io.BytesIO(json.dumps({"sid": "CA" + "2" * 32, "status": "queued"}).encode())
    with patch("core.telephony.urlopen", side_effect=fake_urlopen):
        response = client.post(f"/api/v1/agents/{agent_id}/call", json={"to_number": "+919876543210"})
    assert response.status_code == 202, response.text
    assert response.json()["data"]["call_sid"] == "CA" + "2" * 32
    assert captured["body"]["To"] == ["+919876543210"]
    assert "wss://voice.example.com/api/v1/telephony/stream/" in captured["body"]["Twiml"][0]
    from core import telephony
    telephony._pending.clear()
    telephony._active_call = False

def test_voice_list_marks_copied_library_voices(client, monkeypatch):
    monkeypatch.setenv("ELEVENLABS_API_KEY", "test-key")
    voices = {"voices": [
        {"voice_id": "copied-voice", "name": "Library voice", "category": "professional", "sharing": {"status": "copied"}},
        {"voice_id": "premade-voice", "name": "Premade voice", "category": "premade", "sharing": None},
    ]}
    with patch("app.api.v1.agents.urlopen", return_value=io.BytesIO(json.dumps(voices).encode())):
        response = client.get("/api/v1/agents/providers/elevenlabs/voices")
    assert response.status_code == 200
    listed = response.json()["data"]["voices"]
    assert listed[0]["requires_paid_plan"] is True
    assert listed[1]["requires_paid_plan"] is False
