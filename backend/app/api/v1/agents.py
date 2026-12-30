"""Canonical local agent API. Saving configuration never starts paid services."""
import asyncio
import json
import os
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.schemas.config import AgentConfigRequest, AgentConfigUpdate, AgentResponse, PROVIDERS, PARAMS
from core.agent_manager import agent_manager

router = APIRouter(prefix="/api/v1/agents", tags=["agents"])

@router.get("/providers/elevenlabs/voices", response_model=AgentResponse)
async def get_elevenlabs_voices():
    key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not key:
        return AgentResponse(message="ElevenLabs key is not configured", data={"voices": []})

    def fetch():
        request = Request("https://api.elevenlabs.io/v2/voices?page_size=100", headers={"xi-api-key": key})
        with urlopen(request, timeout=8) as response:
            payload = json.load(response)
        return [{"id": voice["voice_id"], "name": voice.get("name") or voice["voice_id"],
                 "category": voice.get("category"),
                 "requires_paid_plan": (voice.get("sharing") or {}).get("status") == "copied"}
                for voice in payload.get("voices", []) if voice.get("voice_id")]

    try:
        voices = await asyncio.to_thread(fetch)
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"ElevenLabs rejected the voice list request (HTTP {exc.code}). Check the API key and its voice-list permissions.") from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not load ElevenLabs voices ({type(exc).__name__})") from exc
    return AgentResponse(message="Available ElevenLabs voices", data={"voices": voices})

@router.get("/providers/available", response_model=AgentResponse)
async def get_available_providers():
    from core.services.catalog import provider_readiness
    return AgentResponse(message="Provider capabilities", data={
        "providers": {**{key: sorted(value) for key, value in PROVIDERS.items()}, "transport": ["websocket"]},
        "readiness": provider_readiness(),
        "parameters": {category: {provider: sorted(PARAMS[category, provider])
                                  for provider in sorted(providers)}
                       for category, providers in PROVIDERS.items()},
    })

@router.get("/config/template", response_model=AgentResponse)
async def get_config_template():
    templates = [
        {
            "id": "support",
            "name": "Customer support",
            "description": "Answer common questions, troubleshoot clearly, and hand off when needed.",
            "config": AgentConfigRequest(
                agent_id="support_agent", name="Customer Support", description="Handles customer questions and basic troubleshooting.",
                system_prompt="You are a helpful customer support voice agent. Listen carefully, answer from the information the caller provides, and ask one clear question at a time when details are missing. Never invent policies, prices, or account information. If a request needs a human or you cannot resolve it, explain that clearly and offer a handoff.",
                stt={"provider": "Deepgram", "params": {"model": "nova-3", "language": "en"}},
                llm={"provider": "OpenAI", "params": {"model": "gpt-4.1-mini", "temperature": 0.3, "max_tokens": 500}},
                tts={"provider": "OpenAI", "params": {"voice": "alloy"}},
            ).model_dump(mode="json"),
        },
        {
            "id": "appointments",
            "name": "Appointment booking",
            "description": "Collect booking details, confirm the caller’s preferences, and summarize the request.",
            "config": AgentConfigRequest(
                agent_id="appointment_agent", name="Appointment Assistant", description="Helps callers prepare an appointment request.",
                system_prompt="You are a warm appointment-booking voice assistant. Gather the caller’s name, requested service, preferred date and time, and any important notes. Ask concise questions and repeat the details back for confirmation. Do not claim an appointment is booked unless a booking tool confirms it; if no such tool is available, clearly say you are recording a request for follow-up.",
                stt={"provider": "Deepgram", "params": {"model": "nova-3", "language": "en"}},
                llm={"provider": "OpenAI", "params": {"model": "gpt-4.1-mini", "temperature": 0.2, "max_tokens": 450}},
                tts={"provider": "OpenAI", "params": {"voice": "shimmer"}},
            ).model_dump(mode="json"),
        },
        {
            "id": "lead_qualifier",
            "name": "Lead qualification",
            "description": "Understand a prospect’s needs, timeline, and fit through a short conversation.",
            "config": AgentConfigRequest(
                agent_id="lead_qualifier", name="Lead Qualifier", description="Qualifies inbound prospects and captures key context.",
                system_prompt="You are a conversational lead-qualification voice agent. Ask about the caller’s goal, current approach, team or scale, timeline, and what a successful outcome looks like. Keep the conversation natural and brief. Do not pressure the caller or make unsupported product claims. End with a concise summary of their needs and the best next step.",
                stt={"provider": "Deepgram", "params": {"model": "nova-3", "language": "en"}},
                llm={"provider": "OpenAI", "params": {"model": "gpt-4.1-mini", "temperature": 0.5, "max_tokens": 650}},
                tts={"provider": "OpenAI", "params": {"voice": "coral"}},
            ).model_dump(mode="json"),
        },
        {
            "id": "concierge",
            "name": "Realtime concierge",
            "description": "A natural, low-latency voice experience for welcoming and guiding callers.",
            "config": AgentConfigRequest(
                agent_id="concierge_agent", name="Voice Concierge", description="Welcomes callers and helps them find the right next step.",
                system_prompt="You are a friendly voice concierge. Welcome the caller, find out what they need, and guide them to the right next step. Keep replies brief and natural for spoken conversation. Be clear when you do not know something, and never claim to have completed an action without a tool confirming it.",
                pipeline_type="speech-to-speech",
                sts={"provider": "OpenAIRealtime", "params": {"voice": "alloy"}},
            ).model_dump(mode="json"),
        },
    ]
    for template in templates:
        template["config"].pop("agent_id", None)
    return AgentResponse(message="Configuration templates", data={
        "templates": templates,
        "cascaded_template": AgentConfigRequest(
            agent_id="example_agent", system_prompt="You are a concise, helpful voice assistant.",
            stt={"provider": "Deepgram", "params": {}},
            llm={"provider": "OpenAI", "params": {}},
            tts={"provider": "OpenAI", "params": {}},
        ).model_dump(mode="json", exclude={"agent_id"}),
        "speech_to_speech_template": AgentConfigRequest(
            agent_id="example_realtime", pipeline_type="speech-to-speech",
            sts={"provider": "OpenAIRealtime", "params": {}},
        ).model_dump(mode="json", exclude={"agent_id"}),
    })

@router.post("/", response_model=AgentResponse, status_code=201)
async def create_agent(config: AgentConfigRequest):
    agent_id = await agent_manager.create_agent(config.model_dump(mode="json"))
    return AgentResponse(message="Agent saved", agent_id=agent_id, data=await agent_manager.get_agent(agent_id))

class OutboundCallRequest(BaseModel):
    to_number: str = Field(pattern=r"^\+[1-9]\d{1,14}$")

@router.post("/{agent_id}/call", response_model=AgentResponse, status_code=202)
async def call_agent(agent_id: str, request: OutboundCallRequest):
    from core.telephony import dial_agent
    result = await dial_agent(agent_id, request.to_number)
    return AgentResponse(message="Call requested", agent_id=agent_id, data=result)

@router.get("/", response_model=AgentResponse)
async def list_agents():
    return AgentResponse(message="Agents retrieved", data={"agents": await agent_manager.list_agents()})

@router.get("/{agent_id}", response_model=AgentResponse)
async def get_agent(agent_id: str):
    return AgentResponse(message="Agent retrieved", agent_id=agent_id, data=await agent_manager.get_agent(agent_id))

@router.put("/{agent_id}", response_model=AgentResponse)
async def update_agent(agent_id: str, update: AgentConfigUpdate):
    await agent_manager.update_agent_config(agent_id, update.model_dump(mode="json", exclude_unset=True))
    return AgentResponse(message="Agent updated", agent_id=agent_id, data=await agent_manager.get_agent(agent_id))

@router.delete("/{agent_id}", response_model=AgentResponse)
async def delete_agent(agent_id: str):
    await agent_manager.delete_agent(agent_id)
    return AgentResponse(message="Agent deleted", agent_id=agent_id)

@router.post("/{agent_id}/start", response_model=AgentResponse, status_code=202)
async def start_agent(agent_id: str):
    await agent_manager.start_agent(agent_id)
    return AgentResponse(message="Voice startup requested; poll agent status", agent_id=agent_id,
                         data=await agent_manager.get_agent(agent_id))

@router.post("/{agent_id}/stop", response_model=AgentResponse)
async def stop_agent(agent_id: str):
    await agent_manager.stop_agent(agent_id)
    return AgentResponse(message="Agent stopped", agent_id=agent_id, data=await agent_manager.get_agent(agent_id))
